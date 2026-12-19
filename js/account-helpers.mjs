export function isValidNewUsername(rawName) {
  return /^[A-Za-z0-9]+$/.test(String(rawName ?? "").trim());
}

export function findUserByName(users, rawName, normalizeAccountName) {
  const target = normalizeAccountName(rawName).toLowerCase();
  return (
    users.find(
      (user) => normalizeAccountName(user.name).toLowerCase() === target
    ) || null
  );
}
