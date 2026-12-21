export const APP_VERSION = "v1.5.2";
export const MASTER_NAME = "ADMIN";
export const LEGACY_MASTER_NAME = "ASDF";
export const GUEST_NAME = "ゲスト";
export const DEFAULT_MASTER_PASSWORD = "0000";
export const TEST_USER_NAME = "TEST";
export const DEFAULT_TEST_PASSWORD = "1111";

export const ACTIVE_USER_STORAGE_KEY = "ramen_log_active_user_v2";
export const HEART_TAG = "♥";
export const GOOD_TAG = "👍";

export const PREFECTURES = [
  "北海道", "青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県",
  "茨城県", "栃木県", "群馬県", "埼玉県", "千葉県", "東京都", "神奈川県",
  "新潟県", "富山県", "石川県", "福井県", "山梨県", "長野県", "岐阜県",
  "静岡県", "愛知県", "三重県", "滋賀県", "京都府", "大阪府", "兵庫県",
  "奈良県", "和歌山県", "鳥取県", "島根県", "岡山県", "広島県", "山口県",
  "徳島県", "香川県", "愛媛県", "高知県", "福岡県", "佐賀県", "長崎県",
  "熊本県", "大分県", "宮崎県", "鹿児島県", "沖縄県"
];

const PREFECTURE_SET = new Set(PREFECTURES);

export function isValidPrefecture(raw) {
  return PREFECTURE_SET.has(String(raw ?? "").trim());
}

export function normalizeAccountName(rawName) {
  const trimmed = String(rawName ?? "").trim();
  if (trimmed === GUEST_NAME) return GUEST_NAME;
  if (!trimmed) return MASTER_NAME;
  if (trimmed.toUpperCase() === MASTER_NAME || trimmed.toUpperCase() === LEGACY_MASTER_NAME) {
    return MASTER_NAME;
  }
  return trimmed;
}

export function normalizePassword(rawPassword, fallbackPassword = "0000") {
  const digits = String(rawPassword ?? "").replace(/\D/g, "").slice(0, 4);
  if (/^\d{4}$/.test(digits)) return digits;
  return fallbackPassword;
}

export function getDefaultUsers() {
  return [
    { name: MASTER_NAME, password: DEFAULT_MASTER_PASSWORD, avatar: "", isMaster: true, order: 1 },
    { name: TEST_USER_NAME, password: DEFAULT_TEST_PASSWORD, avatar: "", isMaster: false, order: 2 }
  ];
}

export function loadActiveUserName() {
  try {
    const saved = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
    if (saved) return normalizeAccountName(saved);
  } catch (_) {}
  return GUEST_NAME;
}

export function saveActiveUserNameToStorage(name) {
  try {
    const normalized = normalizeAccountName(name);
    if (normalized === GUEST_NAME) {
      localStorage.removeItem(ACTIVE_USER_STORAGE_KEY);
    } else {
      localStorage.setItem(ACTIVE_USER_STORAGE_KEY, normalized);
    }
  } catch (_) {}
}

export const state = {
  users: getDefaultUsers(),
  usersLoaded: false,
  activeUserName: loadActiveUserName(),
  currentNewUserAvatar: "",

  bugReports: [],
  shops: [],
  entries: [],
  favorites: [],
  favoriteIdSet: new Set(),

  activeTab: "shops", // "shops" | "ramens" | "rankings"
  rankMode: "tag", // "tag" | "item"
  selectedShopId: null,
  ramenUserFilter: "",
  currentShopPhotoData: "",
  currentEntryPhotos: [],
  currentRatings: [],
  currentShopPrefecture: "",
  currentShopTags: [],
  currentEntryTags: [],
  currentEntryGood: false,
  editingScoresLocked: false,

  expandedToolbarGroups: new Set(),
  expandedShopTagGroups: new Set()
};

export function setActiveUser(name) {
  const normalized = String(name ?? "").trim() === GUEST_NAME
    ? GUEST_NAME
    : normalizeAccountName(name);
  state.activeUserName = normalized;
  saveActiveUserNameToStorage(normalized);
}

export function isGuestUser(name = state.activeUserName) {
  return normalizeAccountName(name) === GUEST_NAME;
}

export function getFavoriteDocId(userName, shopId) {
  const cleanUser = normalizeAccountName(userName);
  return `${encodeURIComponent(cleanUser)}__${encodeURIComponent(String(shopId))}`;
}

export function rebuildFavoriteSet(favDocs) {
  const nextSet = new Set();
  for (const f of favDocs) {
    const cleanUser = normalizeAccountName(f.userName);
    if (cleanUser && f.shopId) {
      nextSet.add(`${cleanUser}__${f.shopId}`);
    }
  }
  state.favoriteIdSet = nextSet;
}

export function isShopHeart(shop, userName = state.activeUserName) {
  if (!shop?.id) return false;
  const cleanUser = normalizeAccountName(userName);
  return state.favoriteIdSet.has(`${cleanUser}__${shop.id}`);
}

export function getUserInfo(name) {
  const cleanName = normalizeAccountName(name);
  const found = state.users.find((u) => u.name === cleanName);
  const fallbackPw =
    cleanName === MASTER_NAME
      ? DEFAULT_MASTER_PASSWORD
      : cleanName === TEST_USER_NAME
      ? DEFAULT_TEST_PASSWORD
      : "0000";
  return {
    name: cleanName,
    password: normalizePassword(found?.password ?? found?.pin, fallbackPw),
    avatar: found?.avatar || "",
    isMaster: cleanName === MASTER_NAME || Boolean(found?.isMaster),
    order: typeof found?.order === "number" ? found.order : 99
  };
}

export function isCurrentUserMaster() {
  return !isGuestUser() && normalizeAccountName(state.activeUserName) === MASTER_NAME;
}

export function canMasterDeleteUser(targetUserName) {
  if (!isCurrentUserMaster()) return false;
  const cleanTarget = normalizeAccountName(targetUserName);
  if (!cleanTarget || cleanTarget === MASTER_NAME) return false;
  if (cleanTarget === normalizeAccountName(state.activeUserName)) return false;
  return state.users.some((u) => u.name === cleanTarget);
}

export function getOwnerName(item) {
  return normalizeAccountName(item?.createdBy);
}

export function isOwnItem(item) {
  if (isGuestUser()) return false;
  return getOwnerName(item) === normalizeAccountName(state.activeUserName);
}

export function canEditInfo(item) {
  if (!item) return true;
  return isOwnItem(item) || isCurrentUserMaster();
}

export function canEditScores(item) {
  if (!item) return true;
  return isOwnItem(item);
}

export function canDeleteItem(item) {
  if (!item) return false;
  return isOwnItem(item) || isCurrentUserMaster();
}

export function normalizeUserFlagMap(rawMap) {
  const out = {};
  if (!rawMap || typeof rawMap !== "object") return out;
  for (const [k, v] of Object.entries(rawMap)) {
    const cleanUser = normalizeAccountName(k);
    if (cleanUser && Boolean(v)) {
      out[cleanUser] = true;
    }
  }
  return out;
}

export function getEntryGoodsMap(entry) {
  const map = normalizeUserFlagMap(entry?.goodsByUser);
  if (Object.keys(map).length === 0 && Boolean(entry?.good)) {
    map[getOwnerName(entry)] = true;
  }
  return map;
}

export function isEntryGood(entry, userName = state.activeUserName) {
  if (!entry) return false;
  const cleanUser = normalizeAccountName(userName);
  const goodMap = getEntryGoodsMap(entry);
  return Boolean(goodMap[cleanUser]);
}

export function normalizeTags(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    const t = String(item ?? "").trim();
    if (!t || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out;
}

export function getEntryPhotos(entry) {
  const photos = Array.isArray(entry?.photos)
    ? entry.photos.filter((photo) => typeof photo === "string" && photo)
    : [];
  if (photos.length) return photos;
  return typeof entry?.photo === "string" && entry.photo ? [entry.photo] : [];
}

export function isHeartQuery(val) {
  const v = String(val ?? "").trim().toLowerCase();
  return v === "♡" || v === "♥" || v === "お気に入り";
}

export function isGoodQuery(val) {
  const v = String(val ?? "").trim().toLowerCase();
  return v === "👍" || v === "good";
}

export function isSpecialBadgeTag(tag) {
  return isHeartQuery(tag) || isGoodQuery(tag);
}

export function getShopPrefecture(shop) {
  const p = String(shop?.prefecture ?? "").trim();
  return isValidPrefecture(p) ? p : "";
}

export function getShopAreaTags(shop) {
  return normalizeTags(shop?.tags).filter((t) => !isSpecialBadgeTag(t));
}

export function getShopCombinedAreaTags(shop) {
  const pref = getShopPrefecture(shop);
  const areaTags = getShopAreaTags(shop).filter((t) => t !== pref);
  return pref ? [pref, ...areaTags] : areaTags;
}

export function getShopRamenCategoryTags(shopId) {
  const entryTags = state.entries
    .filter((e) => e.shopId === shopId)
    .flatMap((e) => normalizeTags(e.tags))
    .filter((t) => !isSpecialBadgeTag(t));
  return normalizeTags(entryTags);
}

export function getCategorizedPopularTags(limitPerGroup = 14) {
  const areaCounts = new Map();
  const catCounts = new Map();
  const shopMap = new Map(state.shops.map((s) => [s.id, s]));

  for (const shop of state.shops) {
    for (const t of getShopCombinedAreaTags(shop)) {
      areaCounts.set(t, (areaCounts.get(t) || 0) + 1);
    }
  }

  for (const en of state.entries) {
    if (!shopMap.has(en.shopId)) continue;
    for (const t of normalizeTags(en.tags)) {
      if (isSpecialBadgeTag(t)) continue;
      catCounts.set(t, (catCounts.get(t) || 0) + 1);
    }
  }

  const sortEntries = (map) =>
    Array.from(map.entries())
      .sort((a, b) => {
        if (b[1] !== a[1]) return b[1] - a[1];
        return a[0].localeCompare(b[0], "ja");
      })
      .slice(0, limitPerGroup);

  return {
    areas: sortEntries(areaCounts),
    categories: sortEntries(catCounts)
  };
}

export function clampRating(val) {
  let n = parseFloat(val);
  if (Number.isNaN(n)) n = 0;
  n = Math.max(0, Math.min(5, Math.round(n * 10) / 10));
  return n;
}

export function formatRating(val) {
  return clampRating(val).toFixed(1);
}

export function ratingToPercent(val) {
  return Math.max(0, Math.min(100, (clampRating(val) / 5) * 100));
}

export function defaultRatings() {
  return [
    { id: "soup", label: "スープ", value: 4.0, fixed: true },
    { id: "noodle", label: "麺", value: 4.0, fixed: true }
  ];
}

export function normalizeEntryRatings(entry) {
  if (Array.isArray(entry?.ratings) && entry.ratings.length > 0) {
    return entry.ratings.map((r, idx) => ({
      id: r.id || `r_${idx}`,
      label: r.label || "",
      value: clampRating(r.value),
      fixed: r.id === "soup" || r.id === "noodle" || Boolean(r.fixed)
    }));
  }
  const stars = entry?.stars || {};
  const list = [
    { id: "soup", label: "スープ", value: clampRating(stars.soup ?? 4.0), fixed: true },
    { id: "noodle", label: "麺", value: clampRating(stars.noodle ?? 4.0), fixed: true }
  ];
  if (typeof stars.topping === "number" && stars.topping > 0) {
    list.push({ id: "topping", label: "トッピング", value: clampRating(stars.topping), fixed: false });
  }
  if (typeof stars.balance === "number" && stars.balance > 0) {
    list.push({ id: "balance", label: "バランス", value: clampRating(stars.balance), fixed: false });
  }
  return list;
}

export function getShopEntries(shopId) {
  return state.entries
    .filter((e) => e.shopId === shopId)
    .sort((a, b) => {
      const dCmp = (b.date || "").localeCompare(a.date || "");
      if (dCmp !== 0) return dCmp;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
}

export function getShopAvgScore(shopId) {
  const list = state.entries.filter((e) => e.shopId === shopId && typeof e.score === "number");
  if (!list.length) return null;
  const sum = list.reduce((acc, cur) => acc + cur.score, 0);
  return Math.round((sum / list.length) * 10) / 10;
}

export function getShopLatestDate(shopId) {
  const list = getShopEntries(shopId);
  return list.length ? list[0].date || "" : "";
}

export function getGroupedTagsForRanking() {
  const shopMap = new Map(state.shops.map((s) => [s.id, s]));
  const areaCounts = new Map();
  const catCounts = new Map();

  for (const s of state.shops) {
    for (const t of getShopCombinedAreaTags(s)) {
      areaCounts.set(t, (areaCounts.get(t) || 0) + 1);
    }
  }

  for (const en of state.entries) {
    if (!shopMap.has(en.shopId)) continue;
    for (const t of normalizeTags(en.tags)) {
      if (isSpecialBadgeTag(t)) continue;
      catCounts.set(t, (catCounts.get(t) || 0) + 1);
    }
  }

  const sortDesc = (map) =>
    Array.from(map.entries()).sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return a[0].localeCompare(b[0], "ja");
    });

  return {
    areas: sortDesc(areaCounts),
    categories: sortDesc(catCounts)
  };
}

export function getAllRatingItemsForRanking(validEntries) {
  const counts = new Map();
  counts.set("スープ", 0);
  counts.set("麺", 0);

  for (const en of validEntries) {
    for (const r of normalizeEntryRatings(en)) {
      const lbl = (r.label || "").trim();
      if (!lbl) continue;
      counts.set(lbl, (counts.get(lbl) || 0) + 1);
    }
  }

  return Array.from(counts.entries()).sort((a, b) => {
    if (a[0] === "スープ") return -1;
    if (b[0] === "スープ") return 1;
    if (a[0] === "麺") return -1;
    if (b[0] === "麺") return 1;
    if (b[1] !== a[1]) return b[1] - a[1];
    return a[0].localeCompare(b[0], "ja");
  });
}

export function getAverageRankedByItem(validEntries, shopMap, chosenItem) {
  const groups = new Map();

  for (const en of validEntries) {
    const ratings = normalizeEntryRatings(en);
    const found = ratings.find((r) => (r.label || "").trim() === chosenItem);
    if (!found) continue;

    const key = `${en.shopId}__${(en.ramenName || "").trim().toLowerCase()}`;
    let g = groups.get(key);
    if (!g) {
      g = {
        shopId: en.shopId,
        shop: shopMap.get(en.shopId),
        ramenName: en.ramenName || "",
        itemSum: 0,
        itemCount: 0,
        scoreSum: 0,
        scoreCount: 0,
        latestEntry: en
      };
      groups.set(key, g);
    }

    g.itemSum += clampRating(found.value);
    g.itemCount += 1;

    if (typeof en.score === "number") {
      g.scoreSum += en.score;
      g.scoreCount += 1;
    }

    const dCmp = (en.date || "").localeCompare(g.latestEntry.date || "");
    if (dCmp > 0 || (dCmp === 0 && (en.updatedAt || 0) > (g.latestEntry.updatedAt || 0))) {
      g.latestEntry = en;
    }
  }

  return Array.from(groups.values())
    .map((g) => {
      const avgStar = Math.round((g.itemSum / g.itemCount) * 10) / 10;
      const avgScore = g.scoreCount ? Math.round((g.scoreSum / g.scoreCount) * 10) / 10 : -1;
      const photo =
        getEntryPhotos(g.latestEntry)[0] ||
        getEntryPhotos(
          validEntries.find(
            (e) =>
              e.shopId === g.shopId &&
              (e.ramenName || "").trim().toLowerCase() === (g.ramenName || "").trim().toLowerCase() &&
              getEntryPhotos(e).length > 0
          )
        )[0] ||
        "";
      return {
        shopId: g.shopId,
        shop: g.shop,
        ramenName: g.ramenName,
        avgStar,
        avgScore,
        count: g.itemCount,
        latestDate: g.latestEntry?.date || "",
        photo
      };
    })
    .sort((a, b) => {
      if (b.avgStar !== a.avgStar) return b.avgStar - a.avgStar;
      if (b.avgScore !== a.avgScore) return b.avgScore - a.avgScore;
      if (b.count !== a.count) return b.count - a.count;
      return (a.ramenName || "").localeCompare(b.ramenName || "", "ja");
    });
}
