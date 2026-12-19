export function getFirestoreSaveErrorMessage(error) {
  const code = String(error?.code ?? "")
    .toLowerCase()
    .replace(/^firestore\//, "");
  const details = String(error?.message ?? "").toLowerCase();

  if (
    code === "resource-exhausted" ||
    code === "quota-exceeded" ||
    /quota exceeded|resource exhausted/.test(details)
  ) {
    return "Firebaseの利用上限に達した可能性があるため、登録できませんでした。入力内容は保持しています。Firebaseの使用量を確認してください。";
  }

  if (
    code === "invalid-argument" &&
    /(1\s?mib|1\s?mb|1048576|document.*(too large|size)|payload size.*limit|longer than.*bytes)/.test(details)
  ) {
    return "保存データがFirestoreのサイズ上限を超えています。写真を外すか小さくして、もう一度お試しください。入力内容は保持しています。";
  }

  return "保存に失敗しました。入力内容は保持しています。通信状況を確認して、もう一度お試しください。";
}
