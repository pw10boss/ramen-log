import {
  MASTER_NAME,
  GOOD_TAG,
  HEART_TAG,
  PREFECTURES,
  ACTIVE_USER_STORAGE_KEY,
  isValidPrefecture,
  normalizeAccountName,
  normalizePassword,
  getDefaultUsers,
  state,
  isLoggedIn,
  setActiveUser,
  getFavoriteDocId,
  rebuildFavoriteSet,
  canMasterDeleteUser,
  getOwnerName,
  canEditInfo,
  canEditScores,
  canDeleteItem,
  getEntryGoodsMap,
  isEntryGood,
  normalizeTags,
  isHeartQuery,
  isGoodQuery,
  isSpecialBadgeTag,
  getShopPrefecture,
  clampRating,
  formatRating,
  ratingToPercent,
  defaultRatings,
  normalizeEntryRatings,
  getShopEntries,
  getShopAvgScore
} from "./state.js";

import {
  subscribeCollections,
  saveUserDoc,
  deleteUserDoc,
  saveShopDoc,
  deleteShopCascade,
  saveEntryDoc,
  deleteEntryDoc,
  setFavoriteDoc,
  deleteFavoriteDoc,
  saveSampleDataBatch
} from "./firebase.js";

import {
  escapeHtml,
  renderAvatarHtml,
  renderColoredUserNameHtml,
  renderStarMeterHtml,
  renderTopbar,
  renderDetailView,
  renderAllRamensView,
  renderRankingView,
  renderShopListView
} from "./views.js";

const $ = (id) => document.getElementById(id);

let allowAutoRestoreFromFirebase = false;
let hasExplicitLoginInSession = false;

try {
  const rawSaved = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
  if (rawSaved === null) {
    // 初回アクセス（シークレット等）はゲスト（未ログイン）から開始
    localStorage.setItem(ACTIVE_USER_STORAGE_KEY, "");
    state.activeUserName = "";
  } else if (normalizeAccountName(rawSaved)) {
    allowAutoRestoreFromFirebase = true;
  }
} catch (_) {
  state.activeUserName = "";
}

function toggleSetKey(setObj, key) {
  if (setObj.has(key)) {
    setObj.delete(key);
  } else {
    setObj.add(key);
  }
  render();
}

function toggleAppSwitchMenu(forceState = null) {
  const menu = $("appSwitchMenu");
  if (!menu) return;
  const next = typeof forceState === "boolean" ? forceState : !menu.classList.contains("open");
  menu.classList.toggle("open", next);
}

$("switchToRamenBtn")?.addEventListener("click", () => {
  toggleAppSwitchMenu(false);
});

$("switchToIzakayaBtn")?.addEventListener("click", () => {
  toggleAppSwitchMenu(false);
  showToast("居酒屋帳はこれから実装予定です");
});

document.addEventListener("click", (e) => {
  const menu = $("appSwitchMenu");
  if (menu && menu.classList.contains("open")) {
    if (!e.target.closest("#appSwitchMenu") && !e.target.closest("#brandSwitchBtn")) {
      menu.classList.remove("open");
    }
  }
  const prefWrap = $("shopPrefPickerWrap");
  if (prefWrap && !prefWrap.contains(e.target)) {
    closePrefDropdown();
  }
});

function showToast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2200);
}

function requireLoginOrPrompt() {
  if (isLoggedIn()) return true;
  showToast("ログインしてください");
  openAccountModal();
  return false;
}

function setSyncState(text, isSyncing = false) {
  const pill = $("syncStatus");
  pill.textContent = text;
  pill.classList.toggle("syncing", isSyncing);
}

function openModal(id) {
  $(id).classList.add("open");
}

function closeModal(id) {
  $(id).classList.remove("open");
  if (id === "shopModal") closePrefDropdown();
}

document.querySelectorAll("[data-close]").forEach((btn) =>
  btn.addEventListener("click", () => closeModal(btn.dataset.close))
);

document.querySelectorAll(".modal-backdrop").forEach((backdrop) =>
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) {
      backdrop.classList.remove("open");
      if (backdrop.id === "shopModal") closePrefDropdown();
    }
  })
);

function compressImageFile(file, maxW, quality, callback) {
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxW) {
        height = Math.round((height * maxW) / width);
        width = maxW;
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, width, height);
      callback(canvas.toDataURL("image/jpeg", quality));
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

/* 都道府県ピッカー（入力＋絞り込みドロップダウン・47都道府県以外は×） */
function closePrefDropdown() {
  const dd = $("shopPrefDropdown");
  const btn = $("togglePrefDropdownBtn");
  if (dd) dd.classList.remove("open");
  if (btn) btn.setAttribute("aria-expanded", "false");
}

function setPrefError(show) {
  const inp = $("shopPrefectureInput");
  const err = $("shopPrefError");
  if (inp) inp.classList.toggle("is-invalid", Boolean(show));
  if (err) err.style.display = show ? "block" : "none";
}

function renderPrefSelectedChip() {
  const wrap = $("shopPrefSelectedChip");
  const clrBtn = $("clearPrefBtn");
  const pref = state.currentShopPrefecture;
  if (!pref) {
    wrap.innerHTML = "";
    clrBtn.style.display = "none";
    return;
  }
  clrBtn.style.display = "inline-block";
  wrap.innerHTML = `
    <span class="tag-badge is-pref">
      <span>${escapeHtml(pref)}</span>
      <button type="button" class="tag-remove-btn" id="removePrefChipBtn" aria-label="都道府県を解除">✕</button>
    </span>
  `;
  $("removePrefChipBtn")?.addEventListener("click", () => {
    state.currentShopPrefecture = "";
    $("shopPrefectureInput").value = "";
    setPrefError(false);
    renderPrefSelectedChip();
  });
}

function renderPrefDropdown(filterText = "", showAll = false) {
  const dd = $("shopPrefDropdown");
  const btn = $("togglePrefDropdownBtn");
  const q = String(filterText ?? "").trim();

  const matches = showAll || !q
    ? PREFECTURES
    : PREFECTURES.filter((p) => p.includes(q));

  if (!matches.length) {
    dd.innerHTML = `<div class="pref-empty-note">× 一致する都道府県がありません（47都道府県のみ）</div>`;
  } else {
    dd.innerHTML = matches
      .map((p) => {
        const active = p === state.currentShopPrefecture ? " active" : "";
        return `<button type="button" class="pref-option-btn${active}" data-pref-option="${escapeHtml(p)}"><span>${escapeHtml(p)}</span>${p === state.currentShopPrefecture ? "<span>✓</span>" : ""}</button>`;
      })
      .join("");
    dd.querySelectorAll("[data-pref-option]").forEach((optBtn) => {
      optBtn.addEventListener("click", () => {
        const chosen = optBtn.dataset.prefOption;
        state.currentShopPrefecture = chosen;
        $("shopPrefectureInput").value = chosen;
        setPrefError(false);
        renderPrefSelectedChip();
        closePrefDropdown();
      });
    });
  }

  dd.classList.add("open");
