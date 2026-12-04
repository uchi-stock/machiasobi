"use strict";

// CloudWatchのカスタムメトリクスを、ログ(EMF形式)で出す。Lambdaが、ログから自動で取り込む。
// botは、失敗を自分で受け止めて返信するため、Lambdaのエラーには数えられない。その失敗を、アラームで検知する(#254の再発防止)
function emit(name, log = console.log) {
  log(
    JSON.stringify({
      _aws: { Timestamp: Date.now(), CloudWatchMetrics: [{ Namespace: "machiasobi/bot", Dimensions: [[]], Metrics: [{ Name: name, Unit: "Count" }] }] },
      [name]: 1,
    }),
  );
}

module.exports = { emit };
