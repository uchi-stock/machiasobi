// テスト用: POST /answer と シェアのAPIの応答の見本。contract/answer.json・contract/share.jsonの約束を、すべて満たす形にしてある（#503）
export const answerWrong = { correct: false };
export const answerSolved = { correct: true, index: 1, total: 2, finished: false, done: false, rewardCode: null as string | null };

export const shareCampaign = { id: "pre1", name: "プレ", prompt: "お題", requiredText: "仙川", requiredHashtags: ["#仙川謎解き"], requiredUrl: "" };
export const shareCampaigns = { campaigns: [shareCampaign], radar: false };
export const shareSuccess = { status: "SUCCESS", radar: true, message: "シェアを確認しました。" };
export const sharePending = { status: "PENDING", message: "投稿を確認できませんでした。時間をおいて、もう一度試してください。" };
export const shareRejected = { status: "REJECTED", reason: "CONTENT_MISMATCH", message: "指定されたハッシュタグが確認できませんでした。" };
export const shareManualReview = { status: "MANUAL_REVIEW", message: "自動では確認できなかったため、運営が確認します。" };
