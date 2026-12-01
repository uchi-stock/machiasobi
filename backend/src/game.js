"use strict";

const crypto = require("crypto");
const { distance, bearing, isCorrect } = require("./geo");
const { buildItems } = require("./content");
const { parseImage } = require("./image");

const MAX_ACCURACY_M = 50;
const CACHE_MS = 60 * 1000;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function newProgress() {
  return { role: null, index: 0, unlocked: false, hintLevel: 0, attempts: 0, doneAt: null, rewardCode: null, actionStartedAt: null, startedAt: null, surveyed: false, coopCode: null, coopOpenedAt: null };
}

// ゲームの進行ロジック。AWS SDKに依存せず、repositoryを差し替えて単体テストできる。
// 答え・座標などのコンテンツはサーバー側（DynamoDB）にだけ置き、レスポンスには含めない
function createGame(repo, now = () => Date.now()) {
  let cache = null;

  async function course() {
    if (!cache || now() - cache.at > CACHE_MS) cache = { at: now(), value: await repo.getCourse() };
    return cache.value;
  }

  async function load(userId) {
    return (await repo.getProgress(userId)) || newProgress();
  }

  // 画面の文言。運営が設定した値を優先し、未設定なら、これまでの文言を使う
  const DEFAULT_TEXTS = {
    intro: "湧き水「千の釜」が弱まり、街の記憶が薄れていく。記憶の聴き手として、気配をたどって歩こう。",
    finalTitle: "最後の合言葉",
    finalQuestion: "この街の名前は何から生まれた？",
    doneTitle: "千の釜に水が戻った",
    doneMessage: "仙川の記憶が、小瓶いっぱいに溜まった。窓口でこの画面を見せて、証を受け取ろう。",
  };
  function textsOf(meta) {
    const t = (meta && meta.texts) || {};
    const out = {};
    for (const k of Object.keys(DEFAULT_TEXTS)) out[k] = typeof t[k] === "string" && t[k].trim() ? t[k] : DEFAULT_TEXTS[k];
    return out;
  }

  function view(p, c) {
    const spot = c.spots[p.index];
    return {
      role: p.role,
      roles: c.meta.roles,
      texts: textsOf(c.meta),
      index: p.index,
      total: c.spots.length,
      unlocked: p.unlocked,
      finished: p.index >= c.spots.length,
      done: Boolean(p.doneAt),
      surveyed: Boolean(p.surveyed),
      rewardCode: p.rewardCode,
      spotName: p.unlocked && spot ? spot.name : null,
      // 動作確認用。コンテンツ側のmeta.testModeが真のときだけ、次のスポットの座標を返す（答えは返さない）
      testSpot: c.meta.testMode && spot ? { lat: spot.lat, lng: spot.lng } : null,
    };
  }

  // 計測。個人を特定しない件数だけを数える（失敗しても、ゲームは止めない）
  async function stat(name) {
    try {
      if (repo.incrStat) await repo.incrStat(name);
    } catch (e) {
      console.error("stat failed", name);
    }
  }


  const ROOM_TTL_MS = 10 * 60 * 1000;
  const PULSE_WINDOW_MS = 2000;
  const SOLO_WAIT_MS = 60 * 1000;

  // 協力のスポットで、そのスポットに着いている人だけが、協力の操作をできる
  async function coopContext(userId, needRoom) {
    const c = await course();
    const p = await load(userId);
    requireRole(p);
    if (!p.unlocked) throw new HttpError(409, "まだ、その場所に着いていません");
    const spot = c.spots[p.index];
    if (!spot || !spot.action || !(spot.action.players >= 2)) throw new HttpError(409, "このスポットは、協力の出題ではありません");
    if (needRoom && !p.coopCode) throw new HttpError(409, "まだ、部屋に入っていません");
    return { c, p, spot };
  }

  // 部屋の読み取り→変更→版つきの書き込み。同時の書き込みで負けたら、読み直して、数回までやり直す
  async function mutateRoom(code, mutate, after) {
    for (let i = 0; i < 4; i++) {
      const room = await repo.getRoom(code);
      if (!room || room.expiresAtMs < now()) throw new HttpError(410, "合言葉が見つからないか、期限が切れています");
      const v = room.v;
      mutate(room);
      if (await repo.updateRoom(room, v)) return after({ ...room, v: v + 1 });
    }
    throw new HttpError(503, "混み合っています。もう一度、試してください");
  }

  // 参加者の情報（ID）は、返さない。人数と回数だけ
  function coopView(room, spot) {
    return { code: room.code, members: room.members.length, need: room.need, rounds: room.rounds, count: spot.action.count || 1, done: room.done };
  }

  function requireRole(p) {
    if (!p.role) throw new HttpError(409, "役を選んでください");
  }

  return {
    HttpError,

    async getState(userId) {
      const c = await course();
      return view(await load(userId), c);
    },

    async setRole(userId, role) {
      const c = await course();
      if (!c.meta.roles.includes(role)) throw new HttpError(400, "知らない役です");
      const p = await load(userId);
      if (!p.role) {
        p.startedAt = now();
        await stat("started");
        await stat(`hour#${String(new Date(now() + 9 * 3600 * 1000).getUTCHours()).padStart(2, "0")}`); // 時間帯別（日本時間）
      }
      p.role = role;
      await repo.putProgress(userId, p);
      return view(p, c);
    },

    // 位置を受け取り、スポットに着いたかを、サーバー側で判定する
    async locate(userId, body) {
      const c = await course();
      const p = await load(userId);
      requireRole(p);
      const { lat, lng, accuracy } = body || {};
      if (![lat, lng].every((v) => typeof v === "number" && Number.isFinite(v))) throw new HttpError(400, "位置が不正です");
      if (p.index >= c.spots.length) return { status: "finished", ...view(p, c) };
      if (typeof accuracy === "number" && accuracy > MAX_ACCURACY_M) return { status: "low_accuracy", maxAccuracy: MAX_ACCURACY_M };
      const spot = c.spots[p.index];
      const d = distance({ lat, lng }, spot);
      const radius = spot.radius || c.meta.radius || MAX_ACCURACY_M;
      if (d <= radius) {
        if (!p.unlocked) {
          p.unlocked = true;
          await repo.putProgress(userId, p);
          await stat(`reached#${String(p.index + 1).padStart(3, "0")}`);
        }
        return {
          status: "at",
          spotName: spot.name,
          intro: spot.intro || "",
          question: spot.question,
          textAnswer: Array.isArray(spot.answers) && spot.answers.length > 0,
          image: spot.image || null,
          imageAlt: spot.imageAlt || "",
          // 動作で進むスポット。答えや、必要な経過時間は、返さない
          action: spot.action ? { type: spot.action.type, count: spot.action.count || null, seconds: spot.action.seconds || null, players: spot.action.players || null, prompt: spot.action.prompt || "" } : null,
          roleHint: (spot.roleHints && spot.roleHints[p.role]) || "",
          hintLevel: p.hintLevel,
          hints: (spot.hints || []).slice(0, p.hintLevel),
        };
      }
      return { status: "far", distance: Math.round(d / 10) * 10, bearing: bearing({ lat, lng }, spot) };
    },

    async answer(userId, text) {
      const c = await course();
      const p = await load(userId);
      requireRole(p);
      if (!p.unlocked) throw new HttpError(409, "まだ、その場所に着いていません");
      const spot = c.spots[p.index];
      p.attempts += 1;
      if (!isCorrect(text, spot.answers)) {
        await repo.putProgress(userId, p);
        return { correct: false };
      }
      await stat(`solved#${String(p.index + 1).padStart(3, "0")}`);
      p.index += 1;
      p.unlocked = false;
      p.hintLevel = 0;
      await repo.putProgress(userId, p);
      return { correct: true, ...view(p, c) };
    },


    // ---- 協力（複数人で、同時に振る）----
    // 合言葉（4けた）でペアになる。全員が、そのスポットに着いている必要がある。
    // 全員が、2秒以内に振ると、1回成功。action.count回そろえると、全員が先へ進める。
    async coopOpen(userId) {
      const { p, spot } = await coopContext(userId);
      for (let i = 0; i < 8; i++) {
        const code = String(crypto.randomInt(0, 10000)).padStart(4, "0");
        const room = { code, spotIndex: p.index, need: spot.action.players, members: [userId], pulses: {}, rounds: 0, done: false, v: 0, openedAtMs: now(), expiresAtMs: now() + ROOM_TTL_MS };
        if (await repo.createRoom(room, now())) {
          p.coopCode = code; p.coopOpenedAt = now();
          await repo.putProgress(userId, p);
          await stat(`coop#${String(p.index + 1).padStart(3, "0")}`);
          return coopView(room, spot);
        }
      }
      throw new HttpError(503, "合言葉を作れませんでした。もう一度試してください");
    },
    async coopJoin(userId, code) {
      const { p, spot } = await coopContext(userId);
      return mutateRoom(String(code || ""), (room) => {
        if (room.spotIndex !== p.index) throw new HttpError(409, "この合言葉は、別のスポットのものです");
        if (!room.members.includes(userId)) {
          if (room.members.length >= room.need) throw new HttpError(409, "この部屋は、もう人数がそろっています");
          room.members.push(userId);
        }
      }, async (room) => {
        p.coopCode = room.code; p.coopOpenedAt = p.coopOpenedAt || now();
        await repo.putProgress(userId, p);
        return coopView(room, spot);
      });
    },
    // 振ったことを、知らせる。全員の最後の合図が2秒以内にそろえば、1回成功（合図は、いったん空にする）
    async coopPulse(userId) {
      const { p, spot } = await coopContext(userId, true);
      return mutateRoom(p.coopCode, (room) => {
        if (!room.members.includes(userId)) throw new HttpError(409, "この部屋の仲間ではありません");
        if (room.done) return;
        const t = now();
        room.pulses[userId] = t;
        const fresh = room.members.filter((m) => room.pulses[m] !== undefined && t - room.pulses[m] <= PULSE_WINDOW_MS);
        if (fresh.length >= room.need) {
          room.rounds += 1; room.pulses = {};
          if (room.rounds >= (spot.action.count || 1)) room.done = true;
        }
      }, async (room) => coopView(room, spot));
    },
    async coopState(userId) {
      const { p, spot } = await coopContext(userId, true);
      const room = await repo.getRoom(p.coopCode);
      if (!room || room.expiresAtMs < now()) throw new HttpError(410, "合言葉の期限が切れました。もう一度つくってください");
      return coopView(room, spot);
    },
    // 仲間がいないとき: ヒントを使い切り、部屋を作って1分たてば、一人でも進める（人数を1人にする）
    async coopSolo(userId) {
      const { p, spot } = await coopContext(userId, true);
      const hints = spot.hints || [];
      if (p.hintLevel < hints.length) throw new HttpError(409, "まず、ヒントを使い切ってください");
      if (!p.coopOpenedAt || now() - p.coopOpenedAt < SOLO_WAIT_MS) throw new HttpError(409, "もう少し、仲間を待ってみましょう");
      return mutateRoom(p.coopCode, (room) => { room.need = 1; }, async (room) => { await stat(`rescue#${String(p.index + 1).padStart(3, "0")}`); return coopView(room, spot); });
    },
    // 部屋が成功したら、自分の進捗を進める（全員が、それぞれ呼ぶ）
    async coopFinish(userId) {
      const { c, p, spot } = await coopContext(userId, true);
      const room = await repo.getRoom(p.coopCode);
      if (!room || !room.done || !room.members.includes(userId)) return { correct: false, wait: true };
      await stat(`solved#${String(p.index + 1).padStart(3, "0")}`);
      p.index += 1; p.unlocked = false; p.hintLevel = 0; p.actionStartedAt = null; p.coopCode = null; p.coopOpenedAt = null;
      await repo.putProgress(userId, p);
      return { correct: true, ...view(p, c) };
    },

    // 動作で進むスポット（振る・じっとする）。start→doneの経過時間を、サーバーで判定する
    async action(userId, phase) {
      const c = await course();
      const p = await load(userId);
      requireRole(p);
      if (!p.unlocked) throw new HttpError(409, "まだ、その場所に着いていません");
      const spot = c.spots[p.index];
      if (!spot.action) throw new HttpError(409, "このスポットでは、動作は要りません");
      if (phase === "start") {
        p.actionStartedAt = now();
        await repo.putProgress(userId, p);
        return { started: true };
      }
      if (phase !== "done") throw new HttpError(400, "phaseが不正です");
      const a = spot.action;
      // 振る: 1回あたり0.25秒以上、じっとする: 指定の秒数（0.5秒の誤差を許す）。端末の申告だけでは、通さない
      const needMs = a.type === "shake" ? Math.max(1000, a.count * 250) : a.seconds * 1000 - 500;
      if (!p.actionStartedAt || now() - p.actionStartedAt < needMs) return { correct: false, wait: true };
      await stat(`solved#${String(p.index + 1).padStart(3, "0")}`);
      p.index += 1;
      p.unlocked = false;
      p.hintLevel = 0;
      p.actionStartedAt = null;
      await repo.putProgress(userId, p);
      return { correct: true, ...view(p, c) };
    },

    async hint(userId) {
      const c = await course();
      const p = await load(userId);
      requireRole(p);
      if (!p.unlocked) throw new HttpError(409, "まだ、その場所に着いていません");
      const spot = c.spots[p.index];
      const hints = spot.hints || [];
      if (p.hintLevel < hints.length) {
        p.hintLevel += 1;
        await repo.putProgress(userId, p);
        await stat(`hint#${String(p.index + 1).padStart(3, "0")}`);
      }
      const more = p.hintLevel < hints.length;
      // ヒントを使い切ったら、ほかの役の手がかりも見せる（仲間がいなくても、一人で進めるための救済）
      const others = more ? [] : Object.entries(spot.roleHints || {}).filter(([role, text]) => role !== p.role && text).map(([role, text]) => ({ role, text }));
      if (!more && others.length) await stat(`rescue#${String(p.index + 1).padStart(3, "0")}`);
      return { hints: hints.slice(0, p.hintLevel), more, others };
    },

    // 運営用: 1問ずつの編集（フォーム用）。現在のコンテンツを読み、1か所だけ変えて、全体を検証して保存する。
    // 注意: 進行中の参加者は、スポットの番号で進捗を持つため、公開中に並べ替え・削除をすると、位置がずれる
    async upsertSpot(index, spot) {
      const cur = await this.getContent();
      const spots = [...cur.spots];
      if (index === null || index === undefined) spots.push(spot);
      else if (Number.isInteger(index) && index >= 0 && index < spots.length) spots[index] = spot;
      else throw new HttpError(400, "スポットの番号が不正です");
      return this.setContent({ meta: cur.meta, spots });
    },
    async deleteSpot(index) {
      const cur = await this.getContent();
      if (!Number.isInteger(index) || index < 0 || index >= cur.spots.length) throw new HttpError(400, "スポットの番号が不正です");
      if (cur.spots.length <= 1) throw new HttpError(400, "最後の1問は、削除できません");
      return this.setContent({ meta: cur.meta, spots: cur.spots.filter((_, i) => i !== index) });
    },
    async moveSpot(index, direction) {
      const cur = await this.getContent();
      const j = direction === "up" ? index - 1 : direction === "down" ? index + 1 : -1;
      if (!Number.isInteger(index) || index < 0 || index >= cur.spots.length || j < 0 || j >= cur.spots.length) throw new HttpError(400, "並べ替えできません");
      const spots = [...cur.spots];
      [spots[index], spots[j]] = [spots[j], spots[index]];
      return this.setContent({ meta: cur.meta, spots });
    },
    // 全体の設定（役・最終の合言葉・半径・テストモード・協力店）。知らない項目は、そのまま残す
    async updateMeta(meta) {
      const cur = await this.getContent();
      if (!meta || typeof meta !== "object") throw new HttpError(400, "設定が不正です");
      return this.setContent({ meta: { ...cur.meta, ...meta }, spots: cur.spots });
    },

    // 運営用: 画像の登録。画面側で縮小したJPEG等のbase64を受け取り、検査して保存する。「u/<id>」を返す
    async addImage(base64) {
      let img;
      try {
        img = parseImage(base64);
      } catch (e) {
        throw new HttpError(400, e.message);
      }
      await repo.putImage(img.id, img.contentType, img.data);
      return { image: `u/${img.id}` };
    },
    // 公開用: 画像を返す（idは、推測できないランダムな値）
    async getImage(id) {
      const img = await repo.getImage(id);
      if (!img) throw new HttpError(404, "画像が見つかりません");
      return img;
    },

    // 運営用: 現在のコンテンツ（答えを含む）を返す／保存する。保存前に、形式を検証する
    async getContent() {
      cache = null;
      const c = await course();
      const strip = ({ PK, SK, ...rest }) => rest;
      return { meta: strip(c.meta), spots: c.spots.map(strip) };
    },
    async setContent(content) {
      let items;
      try {
        items = buildItems(content);
      } catch (e) {
        throw new HttpError(400, e.message);
      }
      await repo.replaceCourse(items);
      cache = null;
      return { ok: true, spots: content.spots.length };
    },

    // 店先のQRから開く、店主の一言（認証なし）。見に来た回数を、店ごとに数える
    async shop(shopId) {
      const c = await course();
      const sh = (c.meta.shops || []).find((x) => x.id === shopId);
      if (!sh) throw new HttpError(404, "お店が見つかりません");
      await stat(`shop#${sh.id}`);
      return { name: sh.name, line: sh.line };
    },

    // 体験後の1タップ2問（また歩きたい／知らなかった街の話があった）。1人1回。個人は特定せず、はい・いいえの件数だけを数える
    async survey(userId, body) {
      const p = await load(userId);
      if (!p.doneAt) throw new HttpError(409, "完走したあとに、答えられます");
      if (p.surveyed) return { ok: true };
      const b = body || {};
      for (const k of ["again", "learned"]) if (typeof b[k] === "boolean") await stat(`survey#${k}#${b[k] ? "yes" : "no"}`);
      p.surveyed = true;
      await repo.putProgress(userId, p);
      return { ok: true };
    },

    // 運営用の集計。スポットごとの到達・正解・ヒント使用と、開始・完走の件数
    // 運営用: 参加者と進捗の一覧。参加者は匿名(LINEの名前・IDは保存していない)。識別子は、端末トークンのハッシュの先頭6文字
    // 答え・引換コードは、返さない。進んだ順(クリア済み→地点の多い順→最終操作の新しい順)に並べる
    async players() {
      const c = await course();
      const rows = (repo.listProgress ? await repo.listProgress() : []).map(({ userId, progress: p, updatedAt }) => ({
        id: String(userId).slice(0, 6),
        role: p.role || null,
        index: p.index || 0,
        total: c.spots.length,
        hintLevel: p.hintLevel || 0,
        startedAt: p.startedAt || null,
        updatedAt: updatedAt || null,
        done: Boolean(p.doneAt),
      }));
      rows.sort((a, b) => (b.done - a.done) || (b.index - a.index) || String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
      return { count: rows.length, players: rows };
    },
    async stats() {
      const c = await course();
      const raw = repo.getStats ? await repo.getStats() : {};
      const n = (k) => raw[k] || 0;
      const spots = c.spots.map((sp, i) => {
        const id = String(i + 1).padStart(3, "0");
        return { name: sp.name, reached: n(`reached#${id}`), solved: n(`solved#${id}`), hints: n(`hint#${id}`), rescued: n(`rescue#${id}`) };
      });
      const started = n("started");
      const done = n("done");
      const shops = (c.meta.shops || []).map((sh) => ({ id: sh.id, name: sh.name, visits: n(`shop#${sh.id}`) }));
      // 所要時間の中央値: 5分きざみの度数から、中央が入る区間の中心（分）を出す
      const durs = Object.keys(raw).filter((k) => k.startsWith("dur#")).map((k) => ({ from: Number(k.slice(4)), n: raw[k] })).sort((a, b) => a.from - b.from);
      const durTotal = durs.reduce((t, d) => t + d.n, 0);
      let durationMedianMin = null;
      if (durTotal) { let acc = 0; for (const d of durs) { acc += d.n; if (acc >= durTotal / 2) { durationMedianMin = d.from + 2.5; break; } } }
      const hours = Array.from({ length: 24 }, (_, h) => ({ hour: h, count: n(`hour#${String(h).padStart(2, "0")}`) })).filter((x) => x.count > 0);
      const redeemed = n("redeemed");
      const survey = { again: { yes: n("survey#again#yes"), no: n("survey#again#no") }, learned: { yes: n("survey#learned#yes"), no: n("survey#learned#no") } };
      return { started, done, completionRate: started ? Math.round((done / started) * 100) : null, durationMedianMin, durationCount: durTotal, hours, redeemed, redemptionRate: done ? Math.round((redeemed / done) * 100) : null, survey, spots, shops };
    },

    // 窓口スタッフ用。confirmが真のときだけ、使用済みにする（二重引換を防ぐ）
    async redeem(code, confirm) {
      const c = String(code || "").trim().toUpperCase();
      const r = c ? await repo.getReward(c) : null;
      if (!r) return { status: "invalid" };
      if (r.usedAt) return { status: "used", usedAt: r.usedAt };
      if (!confirm) return { status: "valid", issuedAt: r.issuedAt };
      const ok = await repo.markRewardUsed(c, new Date(now()).toISOString());
      if (!ok) return { status: "used" };
      await stat("redeemed");
      return { status: "redeemed" };
    },

    // 全スポットを解いたあとの合言葉。正解で、一回限りの引換コードを発行する
    async final(userId, text) {
      const c = await course();
      const p = await load(userId);
      requireRole(p);
      if (p.index < c.spots.length) throw new HttpError(409, "まだ、すべての記憶を集めていません");
      if (p.doneAt) return { correct: true, ...view(p, c) };
      if (!isCorrect(text, c.meta.finalAnswers)) return { correct: false };
      p.doneAt = new Date(now()).toISOString();
      p.rewardCode = crypto.randomBytes(4).toString("hex").toUpperCase();
      await repo.putProgress(userId, p);
      await repo.putReward(p.rewardCode, { issuedAt: p.doneAt });
      await stat("done");
      // 所要時間（開始→完走）。5分きざみの度数で数え、中央値は、集計のときに出す（個人の時間は残さない）
      if (p.startedAt) {
        const mins = Math.min(180, Math.max(0, Math.round((now() - p.startedAt) / 60000)));
        await stat(`dur#${String(Math.floor(mins / 5) * 5).padStart(3, "0")}`);
      }
      return { correct: true, ...view(p, c) };
    },
  };
}

module.exports = { createGame, HttpError, newProgress };
