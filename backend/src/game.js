"use strict";

const crypto = require("crypto");
const { createPublic } = require("./public");
const { normalizeSrc, createSourceCounter } = require("./source");
const { distance, bearing, isCorrect } = require("./geo");
const { buildItems } = require("./content");
const { parseImage } = require("./image");
const { createCoop } = require("./coop");
const { createLifecycle, HttpError } = require("./lifecycle");
const { createReports } = require("./reports");
const { createFeed } = require("./feed");
const { newProgress, rainy, sid, GROUPS, textsOf, finalAnswersFor, spotFor, atView, buildStats } = require("./views");

const MAX_ACCURACY_M = 50;
const CACHE_MS = 60 * 1000;

// ゲームの進行ロジック。AWS SDKに依存せず、repositoryを差し替えて単体テストできる。
// 答え・座標などのコンテンツはサーバー側（DynamoDB）にだけ置き、レスポンスには含めない
function createGame(baseRepo, now = () => Date.now(), line = null) {
  let cache = null;

  const { repo, eventOf, requireOpen } = createLifecycle({ baseRepo, now, getCache: () => cache, HttpError });

  async function course() {
    if (!cache || now() - cache.at > CACHE_MS) cache = { at: now(), value: await repo.getCourse() };
    return rainy(cache.value);
  }

  const load = async (userId) => (await repo.getProgress(userId)) || newProgress();

  // この参加者の、いまのスポット(区分ごとの差し替えを重ねたもの)
  const spotOf = (c, p) => spotFor(c.spots[p.index], p.group);

  function view(p, c) {
    const spot = c.spots[p.index];
    return {
      group: p.group || null,
      event: eventOf(c), eventMode: c.meta.eventMode === "pre" ? "pre" : "day", // eventMode… pre: プレ参加、day: 当日（運営画面で切り替える）
      rain: Boolean(c.meta.rain && c.all), radarSimpleUntil: c.meta.radarSimpleUntil || 0, // 解いた数がこれ未満のあいだ、レーダーは方向と強さだけ(0は、最初から現行)
      role: p.role,
      roles: c.meta.roles,
      texts: textsOf(c.meta, p.group),
      index: p.index,
      total: c.spots.length,
      unlocked: p.unlocked,
      finished: p.index >= c.spots.length,
      done: Boolean(p.doneAt),
      surveyed: Boolean(p.surveyed),
      rewardCode: p.rewardCode,
      spotName: p.unlocked && spot ? spot.name : null,
      // 動作確認用。コンテンツ側のmeta.testModeが真のときだけ、次のスポットの座標を返す（答えは返さない）
      testSpot: c.meta.testMode && spot ? { lat: spot.lat, lng: spot.lng } : null, testMode: Boolean(c.meta.testMode),
    };
  }

  function requireRole(p) {
    if (!p.role) throw new HttpError(409, "役を選んでください");
  }

  const reports = createReports({ repo, now, HttpError });
  const feed = createFeed({ repo, now, load, line });
  const stat = feed.stat; // 計測(個人を特定しない件数)。started・solved・doneは、他の参加者へも知らせる
  const sources = createSourceCounter({ stat, course });
  const pub = createPublic({ course, stat, sources, eventOf, HttpError });
  const coop = createCoop({ repo, now, course, load, stat, spotOf, view, requireRole, requireOpen, HttpError });

  return {
    HttpError,
    feed: feed.feed, link: feed.link, linkAuto: feed.linkAuto, unlink: feed.unlink,

    async getState(userId) {
      const c = await course();
      return view(await load(userId), c);
    },

    // おとな・こどもの選択。年齢などは聞かない。役の選択の前に選ぶ。進めた後は、変えられない
    async setGroup(userId, group) {
      if (!GROUPS.includes(group)) throw new HttpError(400, "選択が不正です");
      const c = await course();
      requireOpen(c);
      const p = await load(userId);
      if (p.index > 0 || p.unlocked) throw new HttpError(409, "進めたあとは、変えられません");
      if (!p.group) await stat(`group#${group}`);
      p.group = group;
      await repo.putProgress(userId, p);
      return view(p, c);
    },

    async setRole(userId, role, src) {
      const c = await course();
      requireOpen(c);
      if (!c.meta.roles.includes(role)) throw new HttpError(400, "知らない役です");
      const p = await load(userId);
      if (!p.role) {
        p.startedAt = now();
        p.src = normalizeSrc(src, c.meta); // 流入経路(初回接触)。参加の開始時に、1回だけ保存する(#413)
        await Promise.all([stat("started", userId), sources.count(p.src, "started")]);
        await stat(`hour#${String(new Date(now() + 9 * 3600 * 1000).getUTCHours()).padStart(2, "0")}`); // 時間帯別（日本時間）
      }
      p.role = role;
      await repo.putProgress(userId, p);
      return view(p, c);
    },

    // 位置を受け取り、スポットに着いたかを、サーバー側で判定する
    // radarFull: シェアでレーダーが解放済みか(#379)。簡易表示のあいだは、距離そのものを返さない
    async locate(userId, body, radarFull = false) {
      const c = await course();
      requireOpen(c);
      const p = await load(userId);
      requireRole(p);
      const { lat, lng, accuracy } = body || {};
      if (![lat, lng].every((v) => typeof v === "number" && Number.isFinite(v))) throw new HttpError(400, "位置が不正です");
      if (p.index >= c.spots.length) return { status: "finished", ...view(p, c) };
      if (typeof accuracy === "number" && accuracy > MAX_ACCURACY_M) return { status: "low_accuracy", maxAccuracy: MAX_ACCURACY_M };
      const spot = spotOf(c, p);
      const d = distance({ lat, lng }, spot);
      const radius = spot.radius || c.meta.radius || MAX_ACCURACY_M;
      if (d <= radius) {
        if (!p.unlocked) {
          p.unlocked = true;
          await repo.putProgress(userId, p);
          await stat(`reached#${sid(c, p)}`);
        }
        return atView(spot, p, c.meta);
      }
      const b = bearing({ lat, lng }, spot);
      // 簡易表示(未解放で、解いた数が radarSimpleUntil 未満)では、方向と強さの段階だけを返す。
      // 距離を返すと、画面で隠しても通信の中身で分かってしまう(#379)
      if (!radarFull && p.index < (Number(c.meta.radarSimpleUntil) || 0)) {
        return { status: "far", strength: d > 400 ? 1 : d > 150 ? 2 : 3, bearing: b };
      }
      return { status: "far", distance: Math.round(d / 10) * 10, bearing: b };
    },

    async answer(userId, text) {
      const c = await course();
      requireOpen(c);
      const p = await load(userId);
      requireRole(p);
      if (!p.unlocked) throw new HttpError(409, "まだ、その場所に着いていません");
      const spot = spotOf(c, p);
      p.attempts += 1;
      if (!isCorrect(text, spot.answers)) {
        await repo.putProgress(userId, p);
        return { correct: false };
      }
      await stat(`solved#${sid(c, p)}`, userId);
      p.index += 1;
      p.unlocked = false;
      p.hintLevel = 0;
      await repo.putProgress(userId, p);
      return { correct: true, ...view(p, c) };
    },


    ...coop,
    ...require("./testing").createTesting({ repo, course, load, view, newProgress, HttpError }),
    ...reports,

    // 動作で進むスポット（振る・じっとする）。start→doneの経過時間を、サーバーで判定する
    async action(userId, phase) {
      const c = await course();
      requireOpen(c);
      const p = await load(userId);
      requireRole(p);
      if (!p.unlocked) throw new HttpError(409, "まだ、その場所に着いていません");
      const spot = spotOf(c, p);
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
      await stat(`solved#${sid(c, p)}`, userId);
      p.index += 1;
      p.unlocked = false;
      p.hintLevel = 0;
      p.actionStartedAt = null;
      await repo.putProgress(userId, p);
      return { correct: true, ...view(p, c) };
    },

    async hint(userId) {
      const c = await course();
      requireOpen(c);
      const p = await load(userId);
      requireRole(p);
      if (!p.unlocked) throw new HttpError(409, "まだ、その場所に着いていません");
      const spot = spotOf(c, p);
      const hints = spot.hints || [];
      if (p.hintLevel < hints.length) {
        p.hintLevel += 1;
        await repo.putProgress(userId, p);
        await stat(`hint#${sid(c, p)}`);
      }
      const more = p.hintLevel < hints.length;
      // ヒントを使い切ったら、ほかの役の手がかりも見せる（仲間がいなくても、一人で進めるための救済）
      const others = more ? [] : Object.entries(spot.roleHints || {}).filter(([role, text]) => role !== p.role && text).map(([role, text]) => ({ role, text }));
      if (!more && others.length) await stat(`rescue#${sid(c, p)}`);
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
      const j = { up: index - 1, down: index + 1 }[direction] ?? -1;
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
      await course();
      const c = cache.value; // 編集用は、雨天の絞り込み前の全スポット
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

    ...pub, // 公開(認証なし): ランディング・計測・店先のQR(public.js)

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
        group: p.group || null,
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
      return buildStats(c, repo.getStats ? await repo.getStats() : {});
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
      await Promise.all([stat("redeemed"), sources.count(r.src, "redeemed")]);
      return { status: "redeemed" };
    },

    // 全スポットを解いたあとの合言葉。正解で、一回限りの引換コードを発行する
    async final(userId, text) {
      const c = await course();
      requireOpen(c);
      const p = await load(userId);
      requireRole(p);
      if (p.index < c.spots.length) throw new HttpError(409, "まだ、すべての記憶を集めていません");
      if (p.doneAt) return { correct: true, ...view(p, c) };
      if (!isCorrect(text, finalAnswersFor(c.meta, p.group))) return { correct: false };
      p.doneAt = new Date(now()).toISOString();
      p.rewardCode = crypto.randomBytes(4).toString("hex").toUpperCase();
      await repo.putProgress(userId, p);
      await repo.putReward(p.rewardCode, { issuedAt: p.doneAt, src: p.src || "direct" });
      await Promise.all([stat("done", userId), sources.count(p.src, "done")]);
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
