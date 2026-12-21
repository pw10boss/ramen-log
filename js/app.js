import {
  MASTER_NAME,
  GUEST_NAME,
  GOOD_TAG,
  HEART_TAG,
  PREFECTURES,
  isValidPrefecture,
  normalizeAccountName,
  normalizePassword,
  getDefaultUsers,
  state,
  setActiveUser,
  isGuestUser,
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
  getShopAvgScore,
  getEntryPhotos,
  APP_VERSION
} from "./state.js?v=1.5.0";

import {
  subscribeCollections,
  createUserDoc,
  deleteUserDoc,
  saveShopDoc,
  deleteShopCascade,
  saveEntryDoc,
  deleteEntryDoc,
  setFavoriteDoc,
  deleteFavoriteDoc,
  saveSampleDataBatch,
  createBugReport,
  setBugReportStatus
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

import { getFirestoreSaveErrorMessage } from "./save-errors.mjs";
import { findUserByName, isValidNewUsername } from "./account-helpers.mjs";
import { compressSquareImageFile } from "./image-processing.mjs";
import {
  BUG_REPORT_STATUSES,
  canManageBugReports,
  sortBugReportsByDate
} from "./bug-report-utils.mjs";

const $ = (id) => document.getElementById(id);
let entryPhotoProcessingId = 0;
let entryPhotoProcessing = false;
let shopPhotoProcessingId = 0;
let shopPhotoProcessing = false;
let homeViewActive = false;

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

function showHomeView() {
  toggleAppSwitchMenu(false);
  state.selectedShopId = null;
  homeViewActive = true;
  window.scrollTo({ top: 0, behavior: "instant" });
  render();
}

function openRamenApp() {
  toggleAppSwitchMenu(false);
  homeViewActive = false;
  state.activeTab = "shops";
  state.selectedShopId = null;
  window.scrollTo({ top: 0, behavior: "instant" });
  render();
}

$("switchToHomeBtn")?.addEventListener("click", showHomeView);
$("switchToRamenBtn")?.addEventListener("click", openRamenApp);
$("openRamenAppBtn")?.addEventListener("click", openRamenApp);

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

function showToast(msg, duration = 2200) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), duration);
}

function setSyncState(text, isSyncing = false) {
  const pill = $("syncStatus");
  pill.textContent = text;
  pill.classList.toggle("syncing", isSyncing);
}

function handleSaveError(err) {
  console.error(err);
  setSyncState("同期エラー", false);
  showToast(getFirestoreSaveErrorMessage(err), 6000);
}

function openModal(id) {
  $(id).classList.add("open");
}

function closeModal(id) {
  $(id).classList.remove("open");
  if (id === "shopModal") closePrefDropdown();
}

function requireSignedIn() {
  if (!isGuestUser()) return true;
  openAccountModal();
  showToast("この操作にはログインが必要です", 4000);
  return false;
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
  if (btn) btn.setAttribute("aria-expanded", "true");
}

function validateAndCommitPrefInput() {
  const inp = $("shopPrefectureInput");
  const val = String(inp.value ?? "").trim();
  if (!val) {
    state.currentShopPrefecture = "";
    setPrefError(false);
    renderPrefSelectedChip();
    return true;
  }
  if (isValidPrefecture(val)) {
    state.currentShopPrefecture = val;
    setPrefError(false);
    renderPrefSelectedChip();
    return true;
  }
  setPrefError(true);
  return false;
}

$("shopPrefectureInput").addEventListener("input", (e) => {
  const val = e.target.value;
  const trimmed = val.trim();
  if (!trimmed) {
    state.currentShopPrefecture = "";
    setPrefError(false);
    renderPrefSelectedChip();
    renderPrefDropdown("", true);
    return;
  }
  const matches = PREFECTURES.filter((p) => p.includes(trimmed));
  setPrefError(matches.length === 0);
  if (isValidPrefecture(trimmed)) {
    state.currentShopPrefecture = trimmed;
    renderPrefSelectedChip();
  } else if (state.currentShopPrefecture && state.currentShopPrefecture !== trimmed) {
    state.currentShopPrefecture = "";
    renderPrefSelectedChip();
  }
  renderPrefDropdown(trimmed, false);
});

$("shopPrefectureInput").addEventListener("focus", () => {
  renderPrefDropdown($("shopPrefectureInput").value, false);
});

$("togglePrefDropdownBtn").addEventListener("click", () => {
  const dd = $("shopPrefDropdown");
  if (dd.classList.contains("open")) {
    closePrefDropdown();
  } else {
    renderPrefDropdown("", true);
  }
});

$("clearPrefBtn").addEventListener("click", () => {
  state.currentShopPrefecture = "";
  $("shopPrefectureInput").value = "";
  setPrefError(false);
  renderPrefSelectedChip();
  closePrefDropdown();
});

async function toggleShopFavorite(shopId) {
  if (!requireSignedIn()) return;
  const shop = state.shops.find((s) => s.id === shopId);
  if (!shop) return;

  const currentUser = normalizeAccountName(state.activeUserName);
  const key = `${currentUser}__${shopId}`;
  const favDocId = getFavoriteDocId(currentUser, shopId);
  const currentlyFav = state.favoriteIdSet.has(key);

  if (currentlyFav) {
    state.favoriteIdSet.delete(key);
    state.favorites = state.favorites.filter(
      (f) => !(normalizeAccountName(f.userName) === currentUser && f.shopId === shopId)
    );
  } else {
    state.favoriteIdSet.add(key);
    state.favorites = [
      ...state.favorites.filter((f) => !(normalizeAccountName(f.userName) === currentUser && f.shopId === shopId)),
      { id: favDocId, userName: currentUser, shopId, createdAt: Date.now() }
    ];
  }

  render();
  setSyncState("同期中...", true);

  try {
    if (currentlyFav) {
      await deleteFavoriteDoc(favDocId);
      showToast(`${currentUser} のお気に入りから外しました（♡）`);
    } else {
      await setFavoriteDoc(favDocId, {
        userName: currentUser,
        shopId,
        createdAt: Date.now()
      });
      showToast(`${currentUser} のお気に入りに追加しました（♥）`);
    }
  } catch (err) {
    console.error(err);
    showToast("お気に入りの更新に失敗しました");
  }
}

async function deleteAccountByMaster(targetUserName) {
  const cleanTarget = normalizeAccountName(targetUserName);
  if (!canMasterDeleteUser(cleanTarget)) return;
  if (!confirm(`アカウント「${cleanTarget}」を削除しますか？`)) return;

  const targetDoc = state.users.find((u) => u.name === cleanTarget);
  const docId = targetDoc?.docId || cleanTarget;

  if (normalizeAccountName(state.activeUserName) === cleanTarget) {
    setActiveUser(MASTER_NAME);
  }

  setSyncState("同期中...", true);
  try {
    await deleteUserDoc(docId);
    state.users = state.users.filter((u) => u.name !== cleanTarget);
    renderAccountListModal();
    render();
    showToast(`アカウント「${cleanTarget}」を削除しました`);
  } catch (err) {
    console.error(err);
    showToast("アカウントの削除に失敗しました");
  }
}

function openRamensByUser(rawUserName) {
  const cleanName = normalizeAccountName(rawUserName);
  if (!cleanName) return;
  state.activeTab = "ramens";
  state.selectedShopId = null;
  state.ramenUserFilter = cleanName;
  $("ramenSearchInput").value = "";
  window.scrollTo({ top: 0, behavior: "instant" });
  render();
  showToast(`${cleanName} のラーメン記録を表示しています`);
}

function clearRamenUserFilter() {
  if (!state.ramenUserFilter) return;
  state.ramenUserFilter = "";
  render();
  showToast("ユーザー絞り込みを解除しました");
}

function openAccountModal() {
  state.currentNewUserAvatar = "";
  $("adminUsersPanel").style.display = "none";
  $("toggleAdminUsersBtn").setAttribute("aria-expanded", "false");
  $("toggleAdminUsersBtn").textContent = "＋ ユーザー一覧を表示";
  $("loginUserName").value = "";
  $("loginPassword").value = "";
  $("newUserName").value = "";
  $("newUserPassword").value = "";
  $("newUserAvatar").value = "";
  $("newUserAvatarPreview").innerHTML = "?";
  $("clearNewUserAvatarBtn").style.display = "none";
  renderAccountModalState();
  renderAccountListModal();
  openModal("accountModal");
}

function renderAccountModalState() {
  const guest = isGuestUser();
  const accountInfo = $("accountStatusBox");
  accountInfo.style.display = "block";
  accountInfo.textContent = guest
    ? "ゲストとして閲覧中です。記録やお気に入りにはログインしてください。"
    : `${state.activeUserName} でログイン中です。`;
  $("loginForm").style.display = guest ? "block" : "none";
  $("signedInActions").style.display = guest ? "none" : "block";
  $("adminUsersSection").style.display = !guest && state.activeUserName === MASTER_NAME ? "block" : "none";
  if (guest || state.activeUserName !== MASTER_NAME) {
    $("adminUsersPanel").style.display = "none";
    $("toggleAdminUsersBtn").setAttribute("aria-expanded", "false");
    $("toggleAdminUsersBtn").textContent = "＋ ユーザー一覧を表示";
  }
}

function renderAccountListModal() {
  const box = $("accountListBox");
  box.innerHTML = state.users
    .map((u) => {
      const isCurrent = u.name === normalizeAccountName(state.activeUserName);
      const canDel = canMasterDeleteUser(u.name);
      return `
        <div class="user-select-card ${isCurrent ? "active" : ""}">
          <div class="user-select-left">
            ${renderAvatarHtml(u, "user-avatar-sm")}
            <span style="font-size:0.9rem;">${renderColoredUserNameHtml(u)}</span>
          </div>
          <div class="user-select-actions">
            ${isCurrent ? `<span style="font-size:0.76rem; font-weight:800; color:#b45309;">使用中</span>` : ""}
            ${
              canDel
                ? `<button type="button" class="btn-danger-ghost" data-delete-user="${escapeHtml(u.name)}">削除</button>`
                : ""
            }
          </div>
        </div>
      `;
    })
    .join("");

  box.querySelectorAll("[data-delete-user]").forEach((btn) => {
    btn.addEventListener("click", () => {
      deleteAccountByMaster(btn.dataset.deleteUser);
    });
  });
}

$("toggleAdminUsersBtn").addEventListener("click", () => {
  if (isGuestUser() || state.activeUserName !== MASTER_NAME) return;
  const panel = $("adminUsersPanel");
  const isOpen = panel.style.display !== "none";
  panel.style.display = isOpen ? "none" : "block";
  $("toggleAdminUsersBtn").setAttribute("aria-expanded", String(!isOpen));
  $("toggleAdminUsersBtn").textContent = isOpen
    ? "＋ ユーザー一覧を表示"
    : "− ユーザー一覧を閉じる";
});

$("logoutBtn").addEventListener("click", () => {
  setActiveUser(GUEST_NAME);
  state.ramenUserFilter = "";
  closeModal("accountModal");
  render();
  showToast("ゲストに切り替えました");
});

$("loginPassword").addEventListener("input", () => {
  $("loginPassword").value = $("loginPassword").value.replace(/\D/g, "").slice(0, 4);
});

$("loginForm").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!state.usersLoaded) {
    showToast("アカウント情報を読み込み中です。少し待ってからお試しください");
    return;
  }
  const rawName = $("loginUserName").value.trim();
  const enteredPassword = $("loginPassword").value.replace(/\D/g, "");
  const user = findUserByName(state.users, rawName, normalizeAccountName);

  if (!rawName || !/^\d{4}$/.test(enteredPassword) || !user || enteredPassword !== user.password) {
    showToast("ユーザー名またはパスワードが正しくありません");
    return;
  }

  state.ramenUserFilter = "";
  setActiveUser(user.name);
  closeModal("accountModal");
  render();
  showToast(`${user.name} でログインしました`);
});

$("newUserAvatar").addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  compressImageFile(file, 160, 0.78, (dataUrl) => {
    state.currentNewUserAvatar = dataUrl;
    $("newUserAvatarPreview").innerHTML = `<img src="${dataUrl}" class="user-avatar-lg" alt="アイコン" />`;
    $("clearNewUserAvatarBtn").style.display = "inline-block";
  });
});

$("clearNewUserAvatarBtn").addEventListener("click", () => {
  state.currentNewUserAvatar = "";
  $("newUserAvatar").value = "";
  const nameVal = $("newUserName").value.trim();
  $("newUserAvatarPreview").textContent = nameVal ? nameVal.slice(0, 1) : "?";
  $("clearNewUserAvatarBtn").style.display = "none";
});

$("newUserName").addEventListener("input", () => {
  if (!state.currentNewUserAvatar) {
    const v = $("newUserName").value.trim();
    $("newUserAvatarPreview").textContent = v ? v.slice(0, 1) : "?";
  }
});

$("newUserPassword").addEventListener("input", () => {
  $("newUserPassword").value = $("newUserPassword").value.replace(/\D/g, "").slice(0, 4);
});

$("newUserForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!state.usersLoaded) {
    showToast("アカウント情報を読み込み中です。少し待ってからお試しください");
    return;
  }
  const rawName = $("newUserName").value.trim();
  if (!rawName) return;

  if (!isValidNewUsername(rawName)) {
    showToast("ユーザー名は半角英数字のみ使用できます");
    $("newUserName").focus();
    return;
  }

  const pwDigits = $("newUserPassword").value.replace(/\D/g, "");
  if (!/^\d{4}$/.test(pwDigits)) {
    showToast("パスワードは4桁の数字で入力してください");
    $("newUserPassword").focus();
    return;
  }

  const name = normalizeAccountName(rawName);
  if (findUserByName(state.users, name, normalizeAccountName)) {
    showToast("そのユーザー名はすでに使われています");
    $("newUserName").focus();
    return;
  }
  const docId = `user_${encodeURIComponent(name.toLowerCase())}`;

  const userObj = {
    docId,
    name,
    password: pwDigits,
    avatar: state.currentNewUserAvatar,
    isMaster: false,
    order: state.users.length + 10
  };

  setSyncState("同期中...", true);

  try {
    await createUserDoc(docId, {
      name: userObj.name,
      password: userObj.password,
      avatar: userObj.avatar,
      isMaster: userObj.isMaster,
      order: userObj.order,
      updatedAt: Date.now()
    });
    state.ramenUserFilter = "";
    state.currentNewUserAvatar = "";
    setActiveUser(name);
    closeModal("accountModal");
    render();
    showToast(`${name} でログインしました`);
  } catch (err) {
    console.error(err);
    showToast(
      err?.code === "username-already-exists"
        ? "そのユーザー名はすでに使われています"
        : "アカウントの保存に失敗しました"
    );
  }
});

function formatBugReportDate(timestamp) {
  if (!timestamp) return "送信日時を取得中";
  return new Date(timestamp).toLocaleString("ja-JP", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function renderBugReportList() {
  const list = $("bugReportList");
  const orderedReports = sortBugReportsByDate(state.bugReports);
  const isAdmin = canManageBugReports(state.activeUserName, MASTER_NAME);
  $("bugReportCount").textContent = `(${orderedReports.length})`;

  if (!orderedReports.length) {
    list.innerHTML = `<p class="bug-report-empty">まだ報告はありません。</p>`;
    return;
  }

  list.innerHTML = orderedReports
    .map((report) => {
      const currentStatus = BUG_REPORT_STATUSES.some((status) => status.value === report.status)
        ? report.status
        : "new";
      const statusControl = isAdmin
        ? `<label class="bug-report-status-label">対応状況
            <select class="bug-report-status" data-status="${currentStatus}" data-report-status="${escapeHtml(report.id)}" aria-label="${escapeHtml(report.title)}の対応状況">
              ${BUG_REPORT_STATUSES.map(
                (status) =>
                  `<option value="${status.value}" ${status.value === currentStatus ? "selected" : ""}>${status.label}</option>`
              ).join("")}
            </select>
          </label>`
        : `<span class="bug-report-status-badge" data-status="${currentStatus}">${BUG_REPORT_STATUSES.find((status) => status.value === currentStatus)?.label || "未確認"}</span>`;

      return `
        <article class="bug-report-card">
          <div class="bug-report-card-head">
            <h4>${escapeHtml(report.title)}</h4>
            ${statusControl}
          </div>
          <div class="bug-report-meta">
            <span>報告者: ${escapeHtml(report.reporter || GUEST_NAME)}</span>
            <span>${escapeHtml(report.appVersion || "バージョン不明")}</span>
            <time>${escapeHtml(formatBugReportDate(report.reportedAt))}</time>
          </div>
          <p class="bug-report-description">${escapeHtml(report.description)}</p>
          ${report.reproductionSteps ? `<div class="bug-report-extra"><strong>再現手順</strong><p>${escapeHtml(report.reproductionSteps)}</p></div>` : ""}
          ${report.expectedBehavior ? `<div class="bug-report-extra"><strong>期待した動作</strong><p>${escapeHtml(report.expectedBehavior)}</p></div>` : ""}
        </article>
      `;
    })
    .join("");

  if (isAdmin) {
    list.querySelectorAll("[data-report-status]").forEach((select) => {
      select.addEventListener("change", async () => {
        if (!canManageBugReports(state.activeUserName, MASTER_NAME)) return;
        const status = BUG_REPORT_STATUSES.find((item) => item.value === select.value);
        if (!status) return;
        select.dataset.status = status.value;
        setSyncState("同期中...", true);
        try {
          await setBugReportStatus(select.dataset.reportStatus, status.value);
          setSyncState("Firestore同期済み", false);
          showToast("対応状況を更新しました");
        } catch (err) {
          console.error(err);
          setSyncState("同期エラー", false);
          showToast("対応状況を更新できませんでした");
          renderBugReportList();
        }
      });
    });
  }
}

function setBugReportTab(tabName) {
  const isFormTab = tabName === "form";
  const formTab = $("bugReportFormTab");
  const listTab = $("bugReportListTab");
  formTab.classList.toggle("active", isFormTab);
  formTab.setAttribute("aria-selected", String(isFormTab));
  formTab.tabIndex = isFormTab ? 0 : -1;
  listTab.classList.toggle("active", !isFormTab);
  listTab.setAttribute("aria-selected", String(!isFormTab));
  listTab.tabIndex = isFormTab ? -1 : 0;
  $("bugReportFormPanel").hidden = !isFormTab;
  $("bugReportListPanel").hidden = isFormTab;
  if (!isFormTab) renderBugReportList();
}

$("bugReportTabs").addEventListener("keydown", (event) => {
  const activeTab = event.target.closest("[data-report-tab]");
  if (!activeTab) return;
  const tabs = [...$("bugReportTabs").querySelectorAll("[data-report-tab]")];
  const activeIndex = tabs.indexOf(activeTab);
  if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
    event.preventDefault();
    const nextTab = tabs[(activeIndex + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length];
    nextTab.focus();
    setBugReportTab(nextTab.dataset.reportTab);
  } else if (event.key === "Home" || event.key === "End") {
    event.preventDefault();
    const tab = event.key === "Home" ? tabs[0] : tabs[1];
    tab.focus();
    setBugReportTab(tab.dataset.reportTab);
  }
});

$("bugReportTabs").addEventListener("click", (event) => {
  const tab = event.target.closest("[data-report-tab]");
  if (tab) setBugReportTab(tab.dataset.reportTab);
});

function openBugReportsModal() {
  if (isGuestUser()) {
    showToast("ログインするとReportを利用できます");
    return;
  }
  setBugReportTab("form");
  openModal("bugReportsModal");
}

$("bugReportForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (isGuestUser()) {
    showToast("ログインするとReportを利用できます");
    return;
  }
  const title = $("bugReportTitle").value.trim();
  const description = $("bugReportDescription").value.trim();
  if (!title || !description) {
    showToast("タイトルと内容を入力してください");
    return;
  }

  const submitButton = $("submitBugReportBtn");
  submitButton.disabled = true;
  setSyncState("同期中...", true);
  try {
    await createBugReport({
      title,
      description,
      reproductionSteps: $("bugReportSteps").value.trim(),
      expectedBehavior: $("bugReportExpected").value.trim(),
      reporter: isGuestUser() ? GUEST_NAME : state.activeUserName,
      appVersion: APP_VERSION
    });
    $("bugReportForm").reset();
    setSyncState("Firestore同期済み", false);
    showToast("Reportを送信しました");
  } catch (err) {
    console.error(err);
    setSyncState("同期エラー", false);
    showToast("Reportを送信できませんでした");
  } finally {
    submitButton.disabled = false;
  }
});

function updateSearchClearButtons() {
  const shopHasText = Boolean(($("searchInput").value || "").trim());
  const ramenHasText = Boolean(($("ramenSearchInput").value || "").trim()) || Boolean(state.ramenUserFilter);
  $("clearShopSearchBtn").disabled = !shopHasText;
  $("clearRamenSearchBtn").disabled = !ramenHasText;
}

$("clearShopSearchBtn").addEventListener("click", () => {
  if (!($("searchInput").value || "").trim()) return;
  $("searchInput").value = "";
  $("shopTagSelect").value = "";
  render();
  showToast("検索・絞り込みをクリアしました");
});

$("clearRamenSearchBtn").addEventListener("click", () => {
  const hadText = Boolean(($("ramenSearchInput").value || "").trim());
  const hadUser = Boolean(state.ramenUserFilter);
  if (!hadText && !hadUser) return;
  $("ramenSearchInput").value = "";
  $("ramenTagSelect").value = "";
  state.ramenUserFilter = "";
  render();
  showToast("検索・絞り込みをクリアしました");
});

$("shopTagSelect").addEventListener("change", () => {
  const val = $("shopTagSelect").value;
  if (!val) {
    $("searchInput").value = "";
    render();
    return;
  }
  const tagName = val.replace(/^(area|cat):/, "");
  $("searchInput").value = tagName;
  render();
  showToast(`「${tagName}」で絞り込みました`);
});

$("ramenTagSelect").addEventListener("change", () => {
  const val = $("ramenTagSelect").value;
  if (!val) {
    $("ramenSearchInput").value = "";
    render();
    return;
  }
  const tagName = val.replace(/^(area|cat):/, "");
  $("ramenSearchInput").value = tagName;
  render();
  showToast(`「${tagName}」で絞り込みました`);
});

function handleQuickTag(tag, inputEl) {
  const cur = (inputEl.value || "").trim();
  const sameHeart = isHeartQuery(tag) && isHeartQuery(cur);
  const sameGood = isGoodQuery(tag) && isGoodQuery(cur);
  if (sameHeart || sameGood || cur.toLowerCase() === tag.toLowerCase()) {
    inputEl.value = "";
    render();
    showToast("絞り込みを解除しました");
  } else {
    inputEl.value = tag;
    render();
    if (isHeartQuery(tag)) showToast(`${state.activeUserName} のお気に入り（♥）で絞り込みました`);
    else if (isGoodQuery(tag)) showToast(`${state.activeUserName} のGOOD（👍）で絞り込みました`);
    else showToast(`「${tag}」で絞り込みました`);
  }
}

function searchByTag(tag) {
  const val = String(tag ?? "").trim();
  if (!val) return;
  if (isGoodQuery(val)) {
    state.activeTab = "ramens";
    state.selectedShopId = null;
    $("ramenSearchInput").value = GOOD_TAG;
    window.scrollTo({ top: 0, behavior: "instant" });
    render();
    showToast(`${state.activeUserName} のGOOD（👍）で絞り込みました`);
    return;
  }
  if (isHeartQuery(val)) {
    state.activeTab = "shops";
    state.selectedShopId = null;
    $("searchInput").value = HEART_TAG;
    window.scrollTo({ top: 0, behavior: "instant" });
    render();
    showToast(`${state.activeUserName} のお気に入り（♥）で絞り込みました`);
    return;
  }
  if (state.activeTab === "ramens" && !state.selectedShopId) {
    $("ramenSearchInput").value = val;
  } else {
    state.activeTab = "shops";
    state.selectedShopId = null;
    $("searchInput").value = val;
  }
  window.scrollTo({ top: 0, behavior: "instant" });
  render();
  showToast(`「${val}」で検索しました`);
}

function renderTagChips(wrap, list, onRemove) {
  wrap.innerHTML = list
    .map(
      (tag, idx) => `
        <span class="tag-badge">
          <span>${escapeHtml(tag)}</span>
          <button type="button" class="tag-remove-btn" data-del-tag="${idx}" aria-label="${escapeHtml(tag)}を削除">✕</button>
        </span>
      `
    )
    .join("");

  wrap.querySelectorAll("[data-del-tag]").forEach((btn) => {
    btn.addEventListener("click", () => {
      onRemove(Number(btn.dataset.delTag));
    });
  });
}

function parseTagInput(rawVal) {
  return String(rawVal || "")
    .split(/[、,，]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function renderShopTagEditor() {
  const visibleTags = state.currentShopTags.filter((t) => !isSpecialBadgeTag(t));
  renderTagChips($("shopTagList"), visibleTags, (idx) => {
    const target = visibleTags[idx];
    state.currentShopTags = state.currentShopTags.filter((t) => t !== target);
    renderShopTagEditor();
  });
}

function addShopTagFromInput() {
  const inp = $("shopTagInput");
  const parts = parseTagInput(inp.value);
  if (!parts.length) return;
  const cleanParts = parts.filter((p) => !isSpecialBadgeTag(p));
  state.currentShopTags = normalizeTags([...state.currentShopTags, ...cleanParts]);
  inp.value = "";
  renderShopTagEditor();
}

$("addShopTagBtn").addEventListener("click", addShopTagFromInput);
$("shopTagInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    addShopTagFromInput();
  }
});

function syncEntryGoodUI() {
  const btn = $("entryGoodBtn");
  btn.classList.toggle("active", state.currentEntryGood);
  btn.setAttribute("aria-pressed", String(state.currentEntryGood));
  $("entryGoodText").textContent = state.currentEntryGood
    ? `${state.activeUserName} のGOOD登録済み（👍）`
    : `${state.activeUserName} のGOODを追加`;
}

$("entryGoodBtn").addEventListener("click", () => {
  if (!requireSignedIn()) return;
  state.currentEntryGood = !state.currentEntryGood;
  syncEntryGoodUI();
});

function renderEntryTagEditor() {
  const visibleTags = state.currentEntryTags.filter((t) => !isSpecialBadgeTag(t));
  renderTagChips($("entryTagList"), visibleTags, (idx) => {
    const target = visibleTags[idx];
    state.currentEntryTags = state.currentEntryTags.filter((t) => t !== target);
    renderEntryTagEditor();
  });
}

function addEntryTagFromInput() {
  const inp = $("entryTagInput");
  const parts = parseTagInput(inp.value);
  if (!parts.length) return;
  if (parts.some((p) => isGoodQuery(p))) {
    state.currentEntryGood = true;
    syncEntryGoodUI();
  }
  const cleanParts = parts.filter((p) => !isSpecialBadgeTag(p));
  state.currentEntryTags = normalizeTags([...state.currentEntryTags, ...cleanParts]);
  inp.value = "";
  renderEntryTagEditor();
}

$("addEntryTagBtn").addEventListener("click", addEntryTagFromInput);
$("entryTagInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    addEntryTagFromInput();
  }
});

function syncRowUI(wrap, idx) {
  const v = state.currentRatings[idx].value;
  const fillEl = wrap.querySelector(`[data-r-stars="${idx}"] .star-meter-fill`);
  if (fillEl) fillEl.style.width = `${ratingToPercent(v)}%`;
  const numEl = wrap.querySelector(`[data-r-num="${idx}"]`);
  if (numEl && document.activeElement !== numEl) numEl.value = v.toFixed(1);
  const rngEl = wrap.querySelector(`[data-r-range="${idx}"]`);
  if (rngEl && document.activeElement !== rngEl) rngEl.value = v;
}

function buildRatingInputsUI() {
  const wrap = $("ratingInputs");
  const disAttr = state.editingScoresLocked ? "disabled" : "";
  $("addCustomRatingBtn").style.display = state.editingScoresLocked ? "none" : "inline-block";
  $("quickChipsBox").style.display = state.editingScoresLocked ? "none" : "flex";

  wrap.innerHTML = state.currentRatings
    .map((item, idx) => {
      const valStr = formatRating(item.value);
      return `
        <div class="rating-row" data-r-idx="${idx}">
          <div class="rating-row-top">
            ${
              item.fixed
                ? `<span class="rating-label-fixed">${escapeHtml(item.label)}</span>`
                : `<input type="text" class="rating-label-input" data-r-label="${idx}" value="${escapeHtml(item.label)}" placeholder="項目名（例: チャーシュー、ノリ）" ${disAttr} />`
            }
            <div class="rating-star-wrap">
              ${renderStarMeterHtml(item.value, "lg", idx)}
              ${
                item.fixed || state.editingScoresLocked
                  ? ""
                  : `<button type="button" class="btn-ghost" data-r-del="${idx}" title="削除">✕</button>`
              }
            </div>
          </div>
          <div class="rating-row-controls">
            <input type="range" min="0" max="5" step="0.1" value="${valStr}" data-r-range="${idx}" ${disAttr} />
            <input type="number" class="rating-val-input" min="0" max="5" step="0.1" value="${valStr}" data-r-num="${idx}" ${disAttr} />
          </div>
        </div>
      `;
    })
    .join("");

  if (state.editingScoresLocked) return;

  wrap.querySelectorAll("[data-r-label]").forEach((inp) => {
    inp.addEventListener("input", () => {
      const i = Number(inp.dataset.rLabel);
      state.currentRatings[i].label = inp.value;
    });
  });

  wrap.querySelectorAll("[data-r-stars]").forEach((starBox) => {
    const i = Number(starBox.dataset.rStars);
    const updateFromPointer = (clientX) => {
      const rect = starBox.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      state.currentRatings[i].value = clampRating(ratio * 5);
      syncRowUI(wrap, i);
    };

    let dragging = false;
    starBox.addEventListener("pointerdown", (e) => {
      dragging = true;
      starBox.setPointerCapture(e.pointerId);
      updateFromPointer(e.clientX);
    });
    starBox.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      updateFromPointer(e.clientX);
    });
    starBox.addEventListener("pointerup", (e) => {
      dragging = false;
      if (starBox.hasPointerCapture(e.pointerId)) {
        starBox.releasePointerCapture(e.pointerId);
      }
    });
    starBox.addEventListener("pointercancel", () => {
      dragging = false;
    });
  });

  wrap.querySelectorAll("[data-r-range]").forEach((rng) => {
    rng.addEventListener("input", () => {
      const i = Number(rng.dataset.rRange);
      state.currentRatings[i].value = clampRating(rng.value);
      syncRowUI(wrap, i);
    });
  });

  wrap.querySelectorAll("[data-r-num]").forEach((num) => {
    num.addEventListener("input", () => {
      const i = Number(num.dataset.rNum);
      state.currentRatings[i].value = clampRating(num.value);
      syncRowUI(wrap, i);
    });
    num.addEventListener("blur", () => {
      const i = Number(num.dataset.rNum);
      num.value = formatRating(state.currentRatings[i].value);
      syncRowUI(wrap, i);
    });
  });

  wrap.querySelectorAll("[data-r-del]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const i = Number(btn.dataset.rDel);
      state.currentRatings.splice(i, 1);
      buildRatingInputsUI();
    });
  });
}

function addCustomRating(label = "") {
  if (state.editingScoresLocked) return;
  state.currentRatings.push({
    id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    label,
    value: 4.0,
    fixed: false
  });
  buildRatingInputsUI();
  if (!label) {
    const inputs = $("ratingInputs").querySelectorAll("[data-r-label]");
    if (inputs.length) inputs[inputs.length - 1].focus();
  }
}

$("addCustomRatingBtn").addEventListener("click", () => addCustomRating(""));

document.querySelectorAll("[data-quick-label]").forEach((chip) => {
  chip.addEventListener("click", () => {
    if (state.editingScoresLocked) return;
    const lbl = chip.dataset.quickLabel;
    const exists = state.currentRatings.some((r) => r.label.trim() === lbl);
    if (exists) {
      showToast(`「${lbl}」はすでに追加されています`);
      return;
    }
    addCustomRating(lbl);
  });
});

function openShopDetail(shopId) {
  if (!state.shops.some((s) => s.id === shopId)) return;
  toggleAppSwitchMenu(false);
  state.activeTab = "shops";
  state.selectedShopId = shopId;
  window.scrollTo({ top: 0, behavior: "instant" });
  render();
}

function backToShopList() {
  toggleAppSwitchMenu(false);
  state.selectedShopId = null;
  window.scrollTo({ top: 0, behavior: "instant" });
  render();
}

function switchTab(tab) {
  toggleAppSwitchMenu(false);
  state.activeTab = tab;
  state.selectedShopId = null;
  if (tab !== "ramens") {
    state.ramenUserFilter = "";
  }
  window.scrollTo({ top: 0, behavior: "instant" });
  render();
}

$("tabShops").addEventListener("click", () => switchTab("shops"));
$("tabRamens").addEventListener("click", () => switchTab("ramens"));
$("tabRankings").addEventListener("click", () => switchTab("rankings"));

function updateBottomNavUI() {
  $("tabShops").classList.toggle("active", state.activeTab === "shops");
  $("tabRamens").classList.toggle("active", state.activeTab === "ramens");
  $("tabRankings").classList.toggle("active", state.activeTab === "rankings");
}

function setShopPhotoPreview(dataUrl) {
  state.currentShopPhotoData = dataUrl || "";
  const img = $("shopPhotoPreview");
  const clr = $("clearShopPhotoBtn");
  if (state.currentShopPhotoData) {
    img.src = state.currentShopPhotoData;
    img.style.display = "block";
    clr.style.display = "inline-block";
  } else {
    img.src = "";
    img.style.display = "none";
    clr.style.display = "none";
  }
}

$("clearShopPhotoBtn").addEventListener("click", () => {
  shopPhotoProcessingId += 1;
  shopPhotoProcessing = false;
  $("shopPhoto").value = "";
  $("shopPhoto").disabled = false;
  setShopPhotoPreview("");
});

$("shopPhoto").addEventListener("change", (e) => {
  const input = e.target;
  const file = e.target.files?.[0];
  if (!file) return;
  const processingId = ++shopPhotoProcessingId;
  shopPhotoProcessing = true;
  input.disabled = true;
  compressSquareImageFile(file, 400, 0.75)
    .then((dataUrl) => {
      if (processingId === shopPhotoProcessingId) setShopPhotoPreview(dataUrl);
    })
    .catch((err) => {
      console.error(err);
      if (processingId === shopPhotoProcessingId) {
        showToast("店舗写真を読み込めませんでした。別の画像をお試しください");
      }
    })
    .finally(() => {
      if (processingId === shopPhotoProcessingId) {
        shopPhotoProcessing = false;
        input.value = "";
        input.disabled = false;
      }
    });
});

function openShopModal(shop = null) {
  if (!requireSignedIn()) return;
  if (shop && !canEditInfo(shop)) {
    showToast("この店舗を編集する権限がありません");
    return;
  }
  $("shopModalTitle").textContent = shop ? "店舗を編集" : "店舗を登録";
  $("shopEditId").value = shop ? shop.id : "";
  $("shopName").value = shop ? shop.name || "" : "";

  $("shopArea").value = shop ? shop.area || "" : "";
  $("shopUrl").value = shop ? shop.url || "" : "";

  const pref = shop ? getShopPrefecture(shop) : "";
  state.currentShopPrefecture = pref;
  $("shopPrefectureInput").value = pref;
  setPrefError(false);
  renderPrefSelectedChip();
  closePrefDropdown();

  state.currentShopTags = shop ? normalizeTags(shop.tags).filter((t) => !isSpecialBadgeTag(t)) : [];
  $("shopTagInput").value = "";
  renderShopTagEditor();
  shopPhotoProcessingId += 1;
  shopPhotoProcessing = false;
  $("shopPhoto").value = "";
  $("shopPhoto").disabled = false;
  setShopPhotoPreview(shop?.photo || "");
  $("shopMemo").value = shop ? shop.memo || "" : "";
  openModal("shopModal");
}

$("shopForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!requireSignedIn()) return;
  if (shopPhotoProcessing) {
    showToast("写真を処理中です。完了してから保存してください");
    return;
  }
  const name = $("shopName").value.trim();
  if (!name) return;

  if (!validateAndCommitPrefInput()) {
    $("shopPrefectureInput").focus();
    showToast("× 47都道府県以外の入力は登録できません");
    return;
  }

  addShopTagFromInput();

  const editId = $("shopEditId").value;
  const existing = state.shops.find((s) => s.id === editId);
  if (existing && !canEditInfo(existing)) {
    showToast("編集権限がありません");
    return;
  }

  const id = editId || `shop_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const pref = state.currentShopPrefecture;
  const cleanTags = normalizeTags(
    state.currentShopTags.filter((t) => !isSpecialBadgeTag(t) && t !== pref)
  );
  const currentUser = normalizeAccountName(state.activeUserName);
  const owner = existing ? getOwnerName(existing) : currentUser;

  const payload = {
    id,
    name,
    area: $("shopArea").value.trim(),
    url: $("shopUrl").value.trim(),
    prefecture: pref,
    tags: cleanTags,
    photo: state.currentShopPhotoData || "",
    memo: $("shopMemo").value.trim(),
    createdBy: owner,
    createdAt: existing?.createdAt || Date.now(),
    updatedAt: Date.now()
  };

  setSyncState("同期中...", true);
  try {
    await saveShopDoc(id, payload);
    closeModal("shopModal");
    showToast(editId ? "店舗情報を更新しました" : "店舗を登録しました");
  } catch (err) {
    handleSaveError(err);
  }
});

async function deleteShop(shopId) {
  if (!requireSignedIn()) return;
  const shop = state.shops.find((s) => s.id === shopId);
  if (!shop) return;
  if (!canDeleteItem(shop)) {
    showToast("削除権限がありません");
    return;
  }
  if (!confirm(`「${shop.name}」と紐づく記録を削除しますか？`)) return;

  if (state.selectedShopId === shopId) {
    state.selectedShopId = null;
  }

  const relatedEntries = state.entries.filter((e) => e.shopId === shopId);
  const relatedFavorites = state.favorites.filter((f) => f.shopId === shopId);

  setSyncState("同期中...", true);
  try {
    await deleteShopCascade(shopId, relatedEntries, relatedFavorites);
    showToast("削除しました");
  } catch (err) {
    console.error(err);
    showToast("削除に失敗しました");
  }
}

function setPhotoPreview(photos) {
  state.currentEntryPhotos = Array.isArray(photos)
    ? photos.filter((photo) => typeof photo === "string" && photo)
    : [];
  const previewList = $("entryPhotoPreviewList");
  const count = $("entryPhotoCount");
  const clr = $("clearPhotoBtn");
  if (state.currentEntryPhotos.length) {
    previewList.innerHTML = state.currentEntryPhotos
      .map(
        (photo, idx) => `
          <div class="entry-photo-preview-item">
              <img src="${escapeHtml(photo)}" class="entry-photo-preview" alt="写真 ${idx + 1} のプレビュー" />
            <button type="button" class="btn-ghost" data-remove-entry-photo="${idx}">削除</button>
          </div>
        `
      )
      .join("");
    count.textContent = `${state.currentEntryPhotos.length}枚選択中`;
    count.style.display = "block";
    clr.style.display = "inline-block";
  } else {
    previewList.innerHTML = "";
    count.textContent = "";
    count.style.display = "none";
    clr.style.display = "none";
  }
}

function openEntryModal(shopId, entry = null) {
  if (!requireSignedIn()) return;
  if (entry && !canEditInfo(entry)) {
    showToast("この記録を編集する権限がありません");
    return;
  }

  state.editingScoresLocked = Boolean(entry && !canEditScores(entry));
  $("scoreLockBanner").style.display = state.editingScoresLocked ? "block" : "none";

  $("entryModalTitle").textContent = entry ? "ラーメン記録を編集" : "ラーメンを記録";
  $("entryShopId").value = shopId;
  $("entryEditId").value = entry ? entry.id : "";
  $("entryRamenName").value = entry ? entry.ramenName || "" : "";

  state.currentEntryGood = entry ? isEntryGood(entry, state.activeUserName) : false;
  syncEntryGoodUI();

  const today = new Date().toISOString().slice(0, 10);
  $("entryDate").value = entry ? entry.date || today : today;

  const scoreVal = entry && typeof entry.score === "number" ? entry.score : 80;
  $("entryScore").value = scoreVal;
  $("entryScoreRange").value = scoreVal;
  $("entryScore").disabled = state.editingScoresLocked;
  $("entryScoreRange").disabled = state.editingScoresLocked;

  state.currentRatings = entry ? normalizeEntryRatings(entry) : defaultRatings();
  buildRatingInputsUI();

  const rawTags = entry ? normalizeTags(entry.tags).filter((t) => !isSpecialBadgeTag(t)) : [];
  state.currentEntryTags = rawTags;
  $("entryTagInput").value = "";
  renderEntryTagEditor();

  $("entryMemo").value = entry ? entry.memo || "" : "";
  entryPhotoProcessingId += 1;
  entryPhotoProcessing = false;
  $("entryPhoto").value = "";
  $("entryPhoto").disabled = false;
  setPhotoPreview(getEntryPhotos(entry));

  const pastList = getShopEntries(shopId).filter((e) => !entry || e.id !== entry.id);
  const reuseWrap = $("reuseFieldWrap");
  const reuseSel = $("reuseSelect");
  if (!entry && pastList.length > 0) {
    reuseWrap.style.display = "block";
    reuseSel.innerHTML =
      `<option value="">-- 選択しない --</option>` +
      pastList
        .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.date || "")} ${escapeHtml(p.ramenName)} (${escapeHtml(p.score)}点)</option>`)
        .join("");
  } else {
    reuseWrap.style.display = "none";
    reuseSel.value = "";
  }

  openModal("entryModal");
}

$("reuseSelect").addEventListener("change", () => {
  const id = $("reuseSelect").value;
  if (!id) return;
  const src = state.entries.find((e) => e.id === id);
  if (!src) return;
  $("entryRamenName").value = src.ramenName || "";
  state.currentEntryGood = isEntryGood(src, state.activeUserName);
  syncEntryGoodUI();
  if (!state.editingScoresLocked) {
    const sc = typeof src.score === "number" ? src.score : 80;
    $("entryScore").value = sc;
    $("entryScoreRange").value = sc;
    state.currentRatings = normalizeEntryRatings(src);
    buildRatingInputsUI();
  }
  state.currentEntryTags = normalizeTags(src.tags).filter((t) => !isSpecialBadgeTag(t));
  $("entryTagInput").value = "";
  renderEntryTagEditor();
  $("entryMemo").value = src.memo || "";
  setPhotoPreview(getEntryPhotos(src));
  showToast("日付以外の内容をコピーしました");
});

$("entryScoreRange").addEventListener("input", () => {
  if (state.editingScoresLocked) return;
  $("entryScore").value = $("entryScoreRange").value;
});

$("entryScore").addEventListener("input", () => {
  if (state.editingScoresLocked) return;
  let v = Number($("entryScore").value);
  if (Number.isNaN(v)) v = 0;
  v = Math.max(0, Math.min(100, v));
  $("entryScoreRange").value = v;
});

$("clearPhotoBtn").addEventListener("click", () => {
  entryPhotoProcessingId += 1;
  entryPhotoProcessing = false;
  $("entryPhoto").value = "";
  $("entryPhoto").disabled = false;
  setPhotoPreview([]);
});

$("entryPhoto").addEventListener("change", (e) => {
  const input = e.target;
  const files = Array.from(input.files || []);
  if (!files.length) return;

  const processingId = ++entryPhotoProcessingId;
  entryPhotoProcessing = true;
  input.disabled = true;
  Promise.all(files.map((file) => compressSquareImageFile(file, 900, 0.72)))
    .then((photos) => {
      if (processingId === entryPhotoProcessingId) {
        setPhotoPreview([...state.currentEntryPhotos, ...photos]);
      }
    })
    .catch((err) => {
      console.error(err);
      if (processingId === entryPhotoProcessingId) {
        showToast("写真を読み込めませんでした。選択した画像を確認してください");
      }
    })
    .finally(() => {
      if (processingId === entryPhotoProcessingId) {
        entryPhotoProcessing = false;
        input.value = "";
        input.disabled = false;
      }
    });
});

$("entryPhotoPreviewList").addEventListener("click", (e) => {
  const button = e.target.closest("[data-remove-entry-photo]");
  if (!button) return;
  const index = Number(button.dataset.removeEntryPhoto);
  if (!Number.isInteger(index) || index < 0 || index >= state.currentEntryPhotos.length) return;
  setPhotoPreview(state.currentEntryPhotos.filter((_, idx) => idx !== index));
});

$("entryForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!requireSignedIn()) return;
  if (entryPhotoProcessing) {
    showToast("写真を処理中です。完了してから保存してください");
    return;
  }
  const ramenName = $("entryRamenName").value.trim();
  if (!ramenName) return;

  addEntryTagFromInput();

  const shopId = $("entryShopId").value;
  const editId = $("entryEditId").value;
  const existing = state.entries.find((en) => en.id === editId);
  if (existing && !canEditInfo(existing)) {
    showToast("編集権限がありません");
    return;
  }

  const id = editId || `entry_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  let score;
  let cleanedRatings;
  if (existing && state.editingScoresLocked) {
    score = typeof existing.score === "number" ? existing.score : 0;
    cleanedRatings = normalizeEntryRatings(existing);
  } else {
    score = Number($("entryScore").value);
    if (Number.isNaN(score)) score = 0;
    score = Math.max(0, Math.min(100, Math.round(score)));

    cleanedRatings = state.currentRatings
      .map((r) => ({
        id: r.id,
        label: (r.label || "").trim(),
        value: clampRating(r.value),
        fixed: Boolean(r.fixed)
      }))
      .filter((r) => r.label !== "");
  }

  const finalTags = normalizeTags(state.currentEntryTags.filter((t) => !isSpecialBadgeTag(t)));
  const currentUser = normalizeAccountName(state.activeUserName);
  const owner = existing ? getOwnerName(existing) : currentUser;

  const nextGoodsByUser = { ...getEntryGoodsMap(existing) };
  if (state.currentEntryGood) {
    nextGoodsByUser[currentUser] = true;
  } else {
    delete nextGoodsByUser[currentUser];
  }

  const payload = {
    id,
    shopId,
    ramenName,
    goodsByUser: nextGoodsByUser,
    date: $("entryDate").value,
    score,
    ratings: cleanedRatings,
    tags: finalTags,
    memo: $("entryMemo").value.trim(),
    photos: [...state.currentEntryPhotos],
    createdBy: owner,
    updatedAt: Date.now()
  };

  setSyncState("同期中...", true);
  try {
    await saveEntryDoc(id, payload);
    closeModal("entryModal");
    showToast(editId ? "記録を更新しました" : "ラーメンを記録しました");
  } catch (err) {
    handleSaveError(err);
  }
});

async function deleteEntry(entryId) {
  if (!requireSignedIn()) return;
  const en = state.entries.find((e) => e.id === entryId);
  if (!en) return;
  if (!canDeleteItem(en)) {
    showToast("削除権限がありません");
    return;
  }
  if (!confirm("このラーメン記録を削除しますか？")) return;
  setSyncState("同期中...", true);
  try {
    await deleteEntryDoc(entryId);
    showToast("記録を削除しました");
  } catch (err) {
    console.error(err);
    showToast("削除に失敗しました");
  }
}

async function insertSampleData() {
  if (!requireSignedIn()) return;
  setSyncState("同期中...", true);
  try {
    await saveSampleDataBatch(MASTER_NAME);
    showToast("サンプルデータを追加しました");
  } catch (err) {
    console.error(err);
    showToast("追加に失敗しました");
  }
}

const viewHandlers = {
  onToggleAppSwitchMenu: toggleAppSwitchMenu,
  onToggleToolbarGroup: (key) => toggleSetKey(state.expandedToolbarGroups, key),
  onToggleShopTagGroup: (key) => toggleSetKey(state.expandedShopTagGroups, key),
  onOpenShopModal: openShopModal,
  onOpenShopDetail: openShopDetail,
  onBackToShopList: backToShopList,
  onOpenEntryModal: openEntryModal,
  onDeleteShop: deleteShop,
  onDeleteEntry: deleteEntry,
  onToggleFavorite: toggleShopFavorite,
  onSearchTag: searchByTag,
  onQuickTag: handleQuickTag,
  onFilterUser: openRamensByUser,
  onClearRamenUserFilter: clearRamenUserFilter,
  onSwitchTab: switchTab,
  onOpenAccountModal: openAccountModal,
  onOpenBugReports: openBugReportsModal,
  onInsertSampleData: insertSampleData,
  onUpdateSearchClearButtons: updateSearchClearButtons
};

function render() {
  const activeShop = state.selectedShopId ? state.shops.find((s) => s.id === state.selectedShopId) : null;
  if (state.selectedShopId && !activeShop) {
    state.selectedShopId = null;
  }

  updateBottomNavUI();
  renderTopbar(activeShop, viewHandlers, homeViewActive);
  document.body.classList.toggle("home-view-active", homeViewActive);
  $("switchToHomeBtn").classList.toggle("active", homeViewActive);
  $("switchToHomeSub").textContent = homeViewActive ? "表示中" : "アプリ一覧";
  $("switchToRamenBtn").classList.toggle("active", !homeViewActive);
  $("switchToRamenSub").textContent = homeViewActive ? "アプリを開く" : "表示中";

  if (homeViewActive) {
    $("homeView").style.display = "block";
    document.querySelector(".stats-card").style.display = "none";
    $("listView").style.display = "none";
    $("ramenListView").style.display = "none";
    $("rankingView").style.display = "none";
    $("detailView").style.display = "none";
    document.querySelector(".bottom-nav").style.display = "none";
    return;
  }

  $("homeView").style.display = "none";
  document.querySelector(".stats-card").style.display = "";
  document.querySelector(".bottom-nav").style.display = "";

  if (activeShop) {
    const sEntries = getShopEntries(activeShop.id);
    const avg = getShopAvgScore(activeShop.id);
    $("statsLabel").textContent = activeShop.name;
    $("totalShops").textContent = avg !== null ? `${avg}` : "—";
    $("totalShops").nextElementSibling.textContent = "平均点";
    $("totalEntries").textContent = String(sEntries.length);

    $("listView").style.display = "none";
    $("ramenListView").style.display = "none";
    $("rankingView").style.display = "none";
    $("detailView").style.display = "block";
    renderDetailView(activeShop, viewHandlers);
    return;
  }

  $("statsLabel").textContent = isGuestUser() ? "みんなのラーメン記録" : "マイラーメン記録";
  $("totalShops").textContent = String(state.shops.length);
  $("totalShops").nextElementSibling.textContent = "店舗";
  $("totalEntries").textContent = String(state.entries.length);

  $("detailView").style.display = "none";

  if (state.activeTab === "ramens") {
    $("listView").style.display = "none";
    $("rankingView").style.display = "none";
    $("ramenListView").style.display = "block";
    renderAllRamensView(viewHandlers);
    return;
  }

  if (state.activeTab === "rankings") {
    $("listView").style.display = "none";
    $("ramenListView").style.display = "none";
    $("rankingView").style.display = "block";
    renderRankingView(viewHandlers);
    return;
  }

  $("listView").style.display = "block";
  $("ramenListView").style.display = "none";
  $("rankingView").style.display = "none";
  renderShopListView(viewHandlers);
}

let resizeTimer = null;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => render(), 150);
});

$("rankModeTagBtn").addEventListener("click", () => {
  state.rankMode = "tag";
  renderRankingView(viewHandlers);
});
$("rankModeItemBtn").addEventListener("click", () => {
  state.rankMode = "item";
  renderRankingView(viewHandlers);
});
$("rankTagSelect").addEventListener("change", () => renderRankingView(viewHandlers));
$("rankItemSelect").addEventListener("change", () => renderRankingView(viewHandlers));

$("searchInput").addEventListener("input", render);
$("sortSelect").addEventListener("change", render);
$("ramenSearchInput").addEventListener("input", render);
$("ramenSortSelect").addEventListener("change", render);

subscribeCollections({
  normalizeAccountName,
  normalizePassword,
  getDefaultUsers,
  getActiveUserName: () => state.activeUserName,
  setActiveUserName: setActiveUser,
  MASTER_NAME,
  DEFAULT_MASTER_PASSWORD: "0000",
  TEST_USER_NAME: "TEST",
  DEFAULT_TEST_PASSWORD: "1111",
  GUEST_NAME,
  rebuildFavoriteSet,
  setSyncState,
  onUsersUpdated: (nextUsers) => {
    state.users = nextUsers;
    state.usersLoaded = true;
    if ($("accountModal").classList.contains("open")) {
      renderAccountModalState();
      renderAccountListModal();
    }
    render();
  },
  onShopsUpdated: (nextShops) => {
    state.shops = nextShops;
    render();
  },
  onFavoritesUpdated: (nextFavorites) => {
    state.favorites = nextFavorites;
    render();
  },
  onEntriesUpdated: (nextEntries) => {
    state.entries = nextEntries;
    render();
  },
  onBugReportsUpdated: (reports) => {
    state.bugReports = reports;
    if ($("bugReportsModal").classList.contains("open") && !$("bugReportListPanel").hidden) {
      renderBugReportList();
    }
  }
});
