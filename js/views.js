import {
  APP_VERSION,
  HEART_TAG,
  GOOD_TAG,
  state,
  getUserInfo,
  isGuestUser,
  canEditInfo,
  canDeleteItem,
  getOwnerName,
  isShopHeart,
  isEntryGood,
  normalizeTags,
  isHeartQuery,
  isGoodQuery,
  isSpecialBadgeTag,
  getShopPrefecture,
  getShopCombinedAreaTags,
  getShopRamenCategoryTags,
  getCategorizedPopularTags,
  formatRating,
  ratingToPercent,
  normalizeEntryRatings,
  getShopEntries,
  getShopAvgScore,
  getEntryPhotos,
  getShopLatestDate,
  getGroupedTagsForRanking,
  getAllRatingItemsForRanking,
  getAverageRankedByItem
} from "./state.js?v=1.5.0";

const $ = (id) => document.getElementById(id);

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isMobileViewport() {
  return typeof window !== "undefined" && window.matchMedia("(max-width: 639px)").matches;
}

function populateGroupedTagSelect(selectEl, currentQuery) {
  if (!selectEl) return;
  const qTrim = String(currentQuery ?? "").trim().toLowerCase();
  const { areas, categories } = getGroupedTagsForRanking();

  const areaGroupHtml = areas.length
    ? `<optgroup label="エリア別">${areas
        .map(([t, cnt]) => `<option value="area:${escapeHtml(t)}">#${escapeHtml(t)} (${cnt})</option>`)
        .join("")}</optgroup>`
    : "";

  const catGroupHtml = categories.length
    ? `<optgroup label="分類別">${categories
        .map(([t, cnt]) => `<option value="cat:${escapeHtml(t)}">#${escapeHtml(t)} (${cnt})</option>`)
        .join("")}</optgroup>`
    : "";

  selectEl.innerHTML =
    `<option value="">タグ選択...</option>` +
    areaGroupHtml +
    catGroupHtml;

  if (!qTrim) {
    selectEl.value = "";
    return;
  }

  const matchedArea = areas.find(([t]) => t.toLowerCase() === qTrim);
  if (matchedArea) {
    selectEl.value = `area:${matchedArea[0]}`;
    return;
  }
  const matchedCat = categories.find(([t]) => t.toLowerCase() === qTrim);
  if (matchedCat) {
    selectEl.value = `cat:${matchedCat[0]}`;
    return;
  }
  selectEl.value = "";
}

function getGoogleMapsUrl(address) {
  const q = String(address ?? "").trim();
  if (!q) return "";
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

function normalizeHttpUrl(raw) {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
  } catch (_) {}
  return "";
}

function renderAddressHtml(area) {
  const text = String(area ?? "").trim();
  if (!text) return "";
  const mapUrl = getGoogleMapsUrl(text);
  return `<div class="shop-area"><a class="shop-area-link" href="${escapeHtml(mapUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(text)}</a></div>`;
}

function renderExtLinkIconHtml(rawUrl) {
  const safeUrl = normalizeHttpUrl(rawUrl);
  if (!safeUrl) return "";
  return `
    <a class="shop-ext-btn" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" title="リンクを開く" aria-label="リンクを開く">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
        <polyline points="15 3 21 3 21 9"></polyline>
        <line x1="10" y1="14" x2="21" y2="3"></line>
      </svg>
    </a>
  `;
}

function renderShopSidePhotoHtml(photo, shopName) {
  if (!photo) return "";
  return `<img src="${photo}" class="shop-thumb-side" alt="${escapeHtml(shopName || "店舗写真")}" />`;
}

export function renderAvatarHtml(userInfo, sizeClass = "user-avatar-xs") {
  const initial = escapeHtml((userInfo.name || "?").slice(0, 1));
  if (userInfo.avatar) {
    return `<img src="${userInfo.avatar}" class="${sizeClass}" alt="${escapeHtml(userInfo.name)}" />`;
  }
  return `<span class="${sizeClass}" aria-hidden="true">${initial}</span>`;
}

export function renderColoredUserNameHtml(userInfo, extraClass = "") {
  const cls = `user-name-text ${userInfo.isMaster ? "is-master" : ""} ${extraClass}`.trim();
  return `<span class="${cls}">${escapeHtml(userInfo.name)}</span>`;
}

function renderAuthorBadgeHtml(creatorName) {
  const info = getUserInfo(creatorName);
  return `
    <button type="button" class="author-btn" data-filter-user="${escapeHtml(info.name)}" title="${escapeHtml(info.name)} のラーメン一覧を見る">
      ${renderAvatarHtml(info, "user-avatar-xs")}
      ${renderColoredUserNameHtml(info)}
    </button>
  `;
}

function renderShopFavToggleBtnHtml(shop) {
  const hasHeart = isShopHeart(shop, state.activeUserName);
  const label = hasHeart
    ? `${state.activeUserName} のお気に入り解除（♥）`
    : `${state.activeUserName} のお気に入りに追加（♡）`;
  return `
    <button
      type="button"
      class="shop-fav-btn ${hasHeart ? "active" : ""}"
      data-toggle-fav="${escapeHtml(shop.id)}"
      aria-pressed="${String(hasHeart)}"
      title="${escapeHtml(label)}"
      aria-label="${escapeHtml(label)}"
    >${hasHeart ? "♥" : "♡"}</button>
  `;
}

export function renderStarMeterHtml(val, sizeClass = "sm", idxAttr = "") {
  const pct = ratingToPercent(val);
  const attr = idxAttr !== "" ? `data-r-stars="${idxAttr}"` : "";
  return `
    <span class="star-meter ${sizeClass}" ${attr} aria-label="${formatRating(val)} / 5.0">
      <span class="star-meter-bg">★★★★★</span>
      <span class="star-meter-fill" style="width:${pct}%">★★★★★</span>
    </span>
  `;
}

function renderSearchableTagList(tagList, kindClass = "") {
  const filtered = normalizeTags(tagList).filter((t) => !isSpecialBadgeTag(t));
  if (!filtered.length) return "";
  return `<div class="tag-list">${filtered
    .map(
      (t) =>
        `<button type="button" class="tag-search-btn ${kindClass}" data-search-tag="${escapeHtml(t)}">${escapeHtml(t)}</button>`
    )
    .join("")}</div>`;
}

function renderCollapsibleTagGroupRow({
  groupKey,
  captionHtml,
  items,
  expandedSet,
  onToggleKey,
  renderItemHtml,
  mobileLimit = 3,
  desktopLimit = 6
}) {
  if (!items.length) return "";
  const limit = isMobileViewport() ? mobileLimit : desktopLimit;
  const isExpanded = expandedSet.has(groupKey);
  const needsCollapse = items.length > limit;
  const visibleItems = needsCollapse && !isExpanded ? items.slice(0, limit) : items;
  const hiddenCount = items.length - visibleItems.length;

  const toggleBtnHtml = needsCollapse
    ? `<button type="button" class="tag-expand-btn" data-expand-key="${escapeHtml(groupKey)}">${
        isExpanded ? "閉じる" : `＋他${hiddenCount}件`
      }</button>`
    : "";

  const row = document.createElement("div");
  row.className = "tag-group-row";
  row.innerHTML =
    (captionHtml || "") +
    visibleItems.map(renderItemHtml).join("") +
    toggleBtnHtml;

  const btn = row.querySelector("[data-expand-key]");
  if (btn) {
    btn.addEventListener("click", () => onToggleKey(groupKey));
  }
  return row;
}

function renderShopSeparateTagGroupsHtml(containerEl, shopId, pref, areaTags, categoryTags, handlers) {
  const orderedAreas = normalizeTags(areaTags).filter((t) => !isSpecialBadgeTag(t));
  const orderedCats = normalizeTags(categoryTags).filter((t) => !isSpecialBadgeTag(t));
  containerEl.innerHTML = "";
  if (!orderedAreas.length && !orderedCats.length) return;

  const stack = document.createElement("div");
  stack.className = "tag-groups-stack";

  const areaRow = renderCollapsibleTagGroupRow({
    groupKey: `shop:${shopId}:area`,
    captionHtml: `<span class="tag-group-caption">エリア別</span>`,
    items: orderedAreas,
    expandedSet: state.expandedShopTagGroups,
    onToggleKey: handlers.onToggleShopTagGroup,
    mobileLimit: 3,
    desktopLimit: 5,
    renderItemHtml: (t) => {
      const prefClass = pref && t === pref ? " is-pref" : "";
      return `<button type="button" class="tag-search-btn is-area${prefClass}" data-search-tag="${escapeHtml(t)}">${escapeHtml(t)}</button>`;
    }
  });
  if (areaRow) stack.appendChild(areaRow);

  const catRow = renderCollapsibleTagGroupRow({
    groupKey: `shop:${shopId}:cat`,
    captionHtml: `<span class="tag-group-caption">分類別</span>`,
    items: orderedCats,
    expandedSet: state.expandedShopTagGroups,
    onToggleKey: handlers.onToggleShopTagGroup,
    mobileLimit: 2,
    desktopLimit: 4,
    renderItemHtml: (t) =>
      `<button type="button" class="tag-search-btn is-cat" data-search-tag="${escapeHtml(t)}">${escapeHtml(t)}</button>`
  });
  if (catRow) stack.appendChild(catRow);

  stack.querySelectorAll("[data-search-tag]").forEach((btn) => {
    btn.addEventListener("click", () => handlers.onSearchTag(btn.dataset.searchTag));
  });

  containerEl.appendChild(stack);
}

function renderShopQuickFilterStrip(stripEl, currentQuery, handlers) {
  const qTrim = String(currentQuery ?? "").trim();
  const heartActive = isHeartQuery(qTrim);
  const { categories } = getCategorizedPopularTags(14);
  const favShopCount = state.shops.filter((s) => isShopHeart(s, state.activeUserName)).length;

  stripEl.innerHTML = "";

  const topRow = document.createElement("div");
  topRow.className = "filter-strip-row";
  topRow.innerHTML = `
    <button type="button" class="filter-chip heart-chip ${heartActive ? "active" : ""}" data-quick-tag="${HEART_TAG}">
      <span>♥ お気に入り</span>
      <span class="filter-chip-count">${favShopCount}</span>
    </button>
  `;
  topRow.querySelector("[data-quick-tag]").addEventListener("click", () => {
    handlers.onQuickTag(HEART_TAG, $("searchInput"));
  });
  stripEl.appendChild(topRow);

  const catRow = renderCollapsibleTagGroupRow({
    groupKey: "toolbar:shop:cat",
    captionHtml: `<span class="filter-group-label">分類別</span>`,
    items: categories,
    expandedSet: state.expandedToolbarGroups,
    onToggleKey: handlers.onToggleToolbarGroup,
    mobileLimit: 3,
    desktopLimit: 7,
    renderItemHtml: ([tag, cnt]) => {
      const isActive = !heartActive && qTrim.toLowerCase() === tag.toLowerCase();
      return `
        <button type="button" class="filter-chip cat-chip ${isActive ? "active" : ""}" data-quick-tag="${escapeHtml(tag)}">
          <span>#${escapeHtml(tag)}</span>
          <span class="filter-chip-count">${cnt}</span>
        </button>
      `;
    }
  });
  if (catRow) {
    catRow.querySelectorAll("[data-quick-tag]").forEach((btn) => {
      btn.addEventListener("click", () => handlers.onQuickTag(btn.dataset.quickTag, $("searchInput")));
    });
    stripEl.appendChild(catRow);
  }
}

function renderRamenQuickFilterStrip(stripEl, currentQuery, handlers) {
  const qTrim = String(currentQuery ?? "").trim();
  const goodActive = isGoodQuery(qTrim);
  const { categories } = getCategorizedPopularTags(14);

  stripEl.innerHTML = "";

  const topRow = document.createElement("div");
  topRow.className = "filter-strip-row";
  topRow.innerHTML = `
    <button type="button" class="filter-chip good-chip ${goodActive ? "active" : ""}" data-quick-tag="${GOOD_TAG}">
      <span>👍 GOOD</span>
    </button>
  `;
  topRow.querySelector("[data-quick-tag]").addEventListener("click", () => {
    handlers.onQuickTag(GOOD_TAG, $("ramenSearchInput"));
  });
  stripEl.appendChild(topRow);

  const catRow = renderCollapsibleTagGroupRow({
    groupKey: "toolbar:ramen:cat",
    captionHtml: `<span class="filter-group-label">分類別</span>`,
    items: categories,
    expandedSet: state.expandedToolbarGroups,
    onToggleKey: handlers.onToggleToolbarGroup,
    mobileLimit: 3,
    desktopLimit: 7,
    renderItemHtml: ([tag, cnt]) => {
      const isActive = !goodActive && qTrim.toLowerCase() === tag.toLowerCase();
      return `
        <button type="button" class="filter-chip cat-chip ${isActive ? "active" : ""}" data-quick-tag="${escapeHtml(tag)}">
          <span>#${escapeHtml(tag)}</span>
          <span class="filter-chip-count">${cnt}</span>
        </button>
      `;
    }
  });
  if (catRow) {
    catRow.querySelectorAll("[data-quick-tag]").forEach((btn) => {
      btn.addEventListener("click", () => handlers.onQuickTag(btn.dataset.quickTag, $("ramenSearchInput")));
    });
    stripEl.appendChild(catRow);
  }
}

function renderEntryCardHtml(en, showShopName = false) {
  const rList = normalizeEntryRatings(en).filter((r) => r.label.trim() !== "");
  const ratingChips = rList
    .map(
      (r) =>
        `<span class="rating-chip">${escapeHtml(r.label)} ${renderStarMeterHtml(r.value, "sm")} <strong>${formatRating(r.value)}</strong></span>`
    )
    .join("");
  const eTags = normalizeTags(en.tags).filter((t) => !isSpecialBadgeTag(t));
  const entryTagHtml = renderSearchableTagList(eTags, "is-cat");
  const shop = showShopName ? state.shops.find((s) => s.id === en.shopId) : null;
  const shopLinkHtml =
    showShopName && shop
      ? `<button type="button" class="entry-shop-link" data-jump-shop="${escapeHtml(shop.id)}">${escapeHtml(shop.name)}</button>`
      : "";
  const photos = getEntryPhotos(en);
  const photosHtml = photos.length
    ? `
      <div class="entry-photo-gallery">
        <img src="${escapeHtml(photos[0])}" class="entry-photo" alt="${escapeHtml(en.ramenName)}" />
        ${
          photos.length > 1
            ? `
              <button type="button" class="entry-photo-expand-btn" data-toggle-entry-photos aria-expanded="false">
                他${photos.length - 1}枚を表示
              </button>
              <div class="entry-photo-more" hidden>
                ${photos
                  .slice(1)
                  .map(
                    (photo, idx) =>
                      `<img src="${escapeHtml(photo)}" class="entry-photo" alt="${escapeHtml(en.ramenName)} 写真 ${idx + 2}" />`
                  )
                  .join("")}
              </div>
            `
            : ""
        }
      </div>
    `
    : "";
  const hasGood = isEntryGood(en, state.activeUserName);

  const allowEdit = isGuestUser() || canEditInfo(en);
  const allowDel = isGuestUser() || canDeleteItem(en);

  const actionButtonsHtml = `
    <div class="entry-foot-actions">
      ${allowEdit ? `<button type="button" class="btn-ghost" data-edit-entry="${en.id}">編集</button>` : ""}
      ${allowDel ? `<button type="button" class="btn-ghost" data-del-entry="${en.id}">削除</button>` : ""}
    </div>
  `;

  return `
    <article class="entry-item">
      <div class="entry-top">
        <div class="entry-title-group">
          <span class="entry-title">${escapeHtml(en.ramenName)}</span>
          ${hasGood ? `<button type="button" class="side-good-badge" data-search-tag="${GOOD_TAG}" title="${escapeHtml(state.activeUserName)} のGOOD（👍）で絞り込む">👍</button>` : ""}
        </div>
        <span class="entry-score">${escapeHtml(en.score)}点</span>
      </div>
      <div class="entry-meta">
        ${shopLinkHtml}
        <span>${escapeHtml(en.date || "")}</span>
        ${renderAuthorBadgeHtml(getOwnerName(en))}
      </div>
      ${entryTagHtml}
      <div class="entry-ratings">${ratingChips}</div>
      ${photosHtml}
      ${en.memo ? `<div class="entry-memo">${escapeHtml(en.memo)}</div>` : ""}
      <div class="entry-foot">
        <div></div>
        ${actionButtonsHtml}
      </div>
    </article>
  `;
}

function bindEntryCardActions(rootEl, handlers) {
  rootEl.querySelectorAll("[data-toggle-entry-photos]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const more = btn.parentElement.querySelector(".entry-photo-more");
      const expanded = more.hidden;
      more.hidden = !expanded;
      btn.setAttribute("aria-expanded", String(expanded));
      btn.textContent = expanded ? "写真を閉じる" : `他${more.children.length}枚を表示`;
    });
  });
  rootEl.querySelectorAll("[data-search-tag]").forEach((btn) => {
    btn.addEventListener("click", () => handlers.onSearchTag(btn.dataset.searchTag));
  });
  rootEl.querySelectorAll("[data-filter-user]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      handlers.onFilterUser(btn.dataset.filterUser);
    });
  });
  rootEl.querySelectorAll("[data-jump-shop]").forEach((btn) => {
    btn.addEventListener("click", () => handlers.onOpenShopDetail(btn.dataset.jumpShop));
  });
  rootEl.querySelectorAll("[data-edit-entry]").forEach((btn) => {
    const en = state.entries.find((e) => e.id === btn.dataset.editEntry);
    if (en) btn.addEventListener("click", () => handlers.onOpenEntryModal(en.shopId, en));
  });
  rootEl.querySelectorAll("[data-del-entry]").forEach((btn) =>
    btn.addEventListener("click", () => handlers.onDeleteEntry(btn.dataset.delEntry))
  );
}

function renderWreathSvgHtml(rank) {
  const color = rank === 1 ? "#eab308" : rank === 2 ? "#9ca3af" : "#c2410c";
  const leaves = [];
  for (let i = 0; i < 8; i++) {
    const angleLeft = -145 + i * 24;
    const angleRight = 145 - i * 24;
    leaves.push(
      `<ellipse cx="50" cy="14" rx="4.2" ry="9" fill="${color}" opacity="0.88" transform="rotate(${angleLeft} 50 50)" />`
    );
    leaves.push(
      `<ellipse cx="50" cy="14" rx="4.2" ry="9" fill="${color}" opacity="0.88" transform="rotate(${angleRight} 50 50)" />`
    );
  }
  return `
    <svg class="launchpad-wreath" viewBox="0 0 100 100" aria-hidden="true">
      ${leaves.join("")}
    </svg>
  `;
}

function renderLaunchpadCardHtml({ rank, photo, title, subText, scoreText, isStar = false, shopId = "" }) {
  const rankClass = `rank-${rank}`;
  const avatarHtml = photo
    ? `<img src="${photo}" class="launchpad-img" alt="${escapeHtml(title)}" />`
    : `<div class="launchpad-placeholder">${isStar ? "★" : "麺"}</div>`;

  return `
    <div class="launchpad-card ${rankClass}" ${shopId ? `data-rank-shop="${escapeHtml(shopId)}"` : ""}>
      <div class="launchpad-media">
        ${renderWreathSvgHtml(rank)}
        ${avatarHtml}
      </div>
      <div class="launchpad-rank-pill">${rank}位</div>
      <div class="launchpad-name">${escapeHtml(title)}</div>
      ${subText ? `<div class="launchpad-sub">${escapeHtml(subText)}</div>` : ""}
      <div class="launchpad-score ${isStar ? "is-star" : ""}">${escapeHtml(scoreText)}</div>
    </div>
  `;
}

function renderListRankCardHtml({ rank, title, subHtml, scoreText, subScoreText = "店舗評価", isStar = false, shopId = "" }) {
  const badgeStyle =
    rank === 1
      ? "background:#fef3c7; border-color:#f59e0b; color:#b45309;"
      : rank === 2
      ? "background:#f3f4f6; border-color:#9ca3af; color:#374151;"
      : rank === 3
      ? "background:#ffedd5; border-color:#fb923c; color:#c2410c;"
      : "";

  return `
    <article class="rank-card">
      <div class="rank-left">
        <div class="rank-medal" style="${badgeStyle}">${rank}</div>
        <div class="rank-info">
          ${
            shopId
              ? `<button type="button" class="shop-name-btn" style="font-size:1.02rem;" data-rank-shop="${escapeHtml(shopId)}">
                  <span>${escapeHtml(title)}</span>
                  <span class="shop-name-arrow">›</span>
                </button>`
              : `<div class="rank-title">${escapeHtml(title)}</div>`
          }
          <div class="rank-sub">${subHtml}</div>
        </div>
      </div>
      <div class="rank-right">
        <div class="rank-score ${isStar ? "is-star" : ""}">${escapeHtml(scoreText)}</div>
        <div class="rank-sub-score">${escapeHtml(subScoreText)}</div>
      </div>
    </article>
  `;
}

export function renderTopbar(activeShop, handlers, isHomeView = false) {
  const topbar = $("topbarInner");
  const curUser = getUserInfo(state.activeUserName);
  const userBtnHtml = `
    <button type="button" class="user-pill-btn" id="openAccountModalBtn" title="${escapeHtml(curUser.name)}（アカウント切り替え・登録）" aria-label="${escapeHtml(curUser.name)}（アカウント切り替え・登録）">
      ${renderAvatarHtml(curUser, "user-avatar-sm")}
    </button>
  `;
  const reportBtnHtml = isHomeView
    ? ""
    : isGuestUser()
    ? `<button type="button" class="report-button" id="openBugReportsBtn" disabled title="ログインすると利用できます" aria-label="ログインするとReportを利用できます">Report</button>`
    : `<button type="button" class="report-button" id="openBugReportsBtn">Report</button>`;

  if (activeShop) {
    topbar.innerHTML = `
      <div style="display:flex; align-items:center; gap:6px; min-width:0;">
        <button type="button" class="btn-back" id="backToListBtn">← 一覧</button>
        <span style="font-weight:700; font-size:0.94rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(activeShop.name)}</span>
      </div>
      <div class="topbar-right">
        ${reportBtnHtml}
        ${userBtnHtml}
        <button type="button" class="btn-primary" id="detailAddEntryBtn">＋ 記録</button>
      </div>
    `;
    $("backToListBtn").addEventListener("click", handlers.onBackToShopList);
    $("detailAddEntryBtn").addEventListener("click", () => handlers.onOpenEntryModal(activeShop.id, null));
  } else {
    topbar.innerHTML = `
      <div style="display:flex; align-items:center; gap:6px; min-width:0;">
        <button type="button" class="brand" id="brandSwitchBtn" title="アプリを切り替える">
          <span class="brand-badge">${isHomeView ? "H" : "麺"}</span>
          <span class="brand-label">${isHomeView ? "HOME" : "ラーメン帳"}</span>
          <span class="brand-caret">▼</span>
        </button>
        <span class="version-tag">${escapeHtml(APP_VERSION)}</span>
      </div>
      <div class="topbar-right">
        ${reportBtnHtml}
        ${userBtnHtml}
        ${isHomeView ? "" : `<button type="button" class="btn-primary" id="openAddShopBtn">＋ 店舗を登録</button>`}
      </div>
    `;
    $("brandSwitchBtn").addEventListener("click", (e) => {
      e.stopPropagation();
      handlers.onToggleAppSwitchMenu();
    });
    if (!isHomeView) {
      $("openAddShopBtn").addEventListener("click", () => handlers.onOpenShopModal());
    }
  }

  $("openAccountModalBtn").addEventListener("click", handlers.onOpenAccountModal);
  if (!isHomeView) {
    $("openBugReportsBtn").addEventListener("click", handlers.onOpenBugReports);
  }
}

export function renderDetailView(shop, handlers) {
  const sEntries = getShopEntries(shop.id);
  const avg = getShopAvgScore(shop.id);
  const pref = getShopPrefecture(shop);
  const combinedAreaTags = getShopCombinedAreaTags(shop);
  const allowEdit = isGuestUser() || canEditInfo(shop);
  const allowDel = isGuestUser() || canDeleteItem(shop);

  const entriesHtml = sEntries.length
    ? sEntries.map((en) => renderEntryCardHtml(en, false)).join("")
    : `
      <div class="empty-box">
        <div class="empty-title">まだラーメンが記録されていません</div>
        <div class="empty-desc">「＋ ラーメンを記録」から食べた一杯を記録しましょう。</div>
        <div class="empty-actions">
          <button type="button" class="btn-danger-solid" id="emptyAddEntryBtn">＋ ラーメンを記録</button>
        </div>
      </div>
    `;

  $("detailView").innerHTML = `
    <section class="detail-shop-banner">
      <div class="detail-shop-top">
        <div class="shop-main-info">
          <div class="shop-three-lines">
            <div class="shop-title-row">
              <h2 class="detail-shop-title">${escapeHtml(shop.name)}</h2>
              ${renderShopFavToggleBtnHtml(shop)}
              ${renderExtLinkIconHtml(shop.url)}
            </div>
            ${renderAddressHtml(shop.area)}
            <div class="detail-area-mount"></div>
          </div>
          ${renderShopSidePhotoHtml(shop.photo, shop.name)}
        </div>
        <div class="shop-score-box">
          <div class="shop-score">${avg !== null ? `${avg}点` : "—"}</div>
          <div class="shop-count">${sEntries.length}杯記録</div>
        </div>
      </div>
      ${shop.memo ? `<div class="shop-memo">${escapeHtml(shop.memo)}</div>` : ""}
      <div class="shop-actions">
        <button type="button" class="btn-primary" id="bannerAddEntryBtn">＋ ラーメンを記録</button>
        ${allowEdit ? `<button type="button" class="btn-ghost" id="bannerEditShopBtn">店舗を編集</button>` : ""}
        ${allowDel ? `<button type="button" class="btn-ghost" id="bannerDelShopBtn">店舗を削除</button>` : ""}
      </div>
    </section>

    <h3 class="detail-heading">登録したラーメン一覧（${sEntries.length}杯）</h3>
    <section class="entries">${entriesHtml}</section>
  `;

  const detailAreaMount = $("detailView").querySelector(".detail-area-mount");
  if (combinedAreaTags.length) {
    const row = document.createElement("div");
    row.className = "tag-group-row";
    row.innerHTML =
      `<span class="tag-group-caption">エリア別</span>` +
      combinedAreaTags
        .map((t) => {
          const prefClass = pref && t === pref ? " is-pref" : "";
          return `<button type="button" class="tag-search-btn is-area${prefClass}" data-search-tag="${escapeHtml(t)}">${escapeHtml(t)}</button>`;
        })
        .join("");
    detailAreaMount.appendChild(row);
  }

  $("detailView").querySelectorAll("[data-search-tag]").forEach((btn) => {
    btn.addEventListener("click", () => handlers.onSearchTag(btn.dataset.searchTag));
  });
  bindEntryCardActions($("detailView"), handlers);
  $("detailView").querySelectorAll("[data-toggle-fav]").forEach((btn) =>
    btn.addEventListener("click", () => handlers.onToggleFavorite(btn.dataset.toggleFav))
  );
  $("bannerAddEntryBtn").addEventListener("click", () => handlers.onOpenEntryModal(shop.id, null));
  if (allowEdit) $("bannerEditShopBtn").addEventListener("click", () => handlers.onOpenShopModal(shop));
  if (allowDel) $("bannerDelShopBtn").addEventListener("click", () => handlers.onDeleteShop(shop.id));
  const emptyBtn = $("emptyAddEntryBtn");
  if (emptyBtn) emptyBtn.addEventListener("click", () => handlers.onOpenEntryModal(shop.id, null));
}

export function renderAllRamensView(handlers) {
  const rawQ = $("ramenSearchInput").value || "";
  handlers.onUpdateSearchClearButtons();
  populateGroupedTagSelect($("ramenTagSelect"), rawQ);
  renderRamenQuickFilterStrip($("ramenQuickFilterStrip"), rawQ, handlers);

  const bannerEl = $("ramenUserFilterBanner");
  if (state.ramenUserFilter) {
    const uInfo = getUserInfo(state.ramenUserFilter);
    bannerEl.style.display = "block";
    bannerEl.innerHTML = `
      <div class="user-filter-banner">
        <span style="display:inline-flex; align-items:center; gap:6px;">
          ${renderAvatarHtml(uInfo, "user-avatar-xs")}
          ${renderColoredUserNameHtml(uInfo)}
          <span>が登録したラーメン一覧</span>
        </span>
        <button type="button" class="user-filter-clear-btn" id="clearRamenUserFilterBtn">ユーザー解除</button>
      </div>
    `;
    $("clearRamenUserFilterBtn").addEventListener("click", handlers.onClearRamenUserFilter);
  } else {
    bannerEl.style.display = "none";
    bannerEl.innerHTML = "";
  }

  const q = rawQ.trim().toLowerCase();
  const sortMode = $("ramenSortSelect").value;

  const shopMap = new Map(state.shops.map((s) => [s.id, s]));
  const validEntries = state.entries.filter((e) => shopMap.has(e.shopId));

  let filtered = validEntries.filter((en) => {
    if (state.ramenUserFilter && getOwnerName(en) !== state.ramenUserFilter) {
      return false;
    }
    if (!q) return true;
    const shop = shopMap.get(en.shopId);
    if (isGoodQuery(q)) {
      return isEntryGood(en, state.activeUserName);
    }
    if (isHeartQuery(q)) {
      return isShopHeart(shop, state.activeUserName);
    }
    return (
      (en.ramenName || "").toLowerCase().includes(q) ||
      (en.memo || "").toLowerCase().includes(q) ||
      getOwnerName(en).toLowerCase().includes(q) ||
      normalizeTags(en.tags)
        .filter((t) => !isSpecialBadgeTag(t))
        .some((t) => t.toLowerCase().includes(q)) ||
      (shop?.name || "").toLowerCase().includes(q) ||
      (shop?.area || "").toLowerCase().includes(q) ||
      getShopCombinedAreaTags(shop).some((t) => t.toLowerCase().includes(q))
    );
  });

  filtered.sort((a, b) => {
    if (sortMode === "scoreDesc") {
      const sa = typeof a.score === "number" ? a.score : -1;
      const sb = typeof b.score === "number" ? b.score : -1;
      if (sb !== sa) return sb - sa;
      return (b.date || "").localeCompare(a.date || "");
    }
    if (sortMode === "ramenAsc") {
      return (a.ramenName || "").localeCompare(b.ramenName || "", "ja");
    }
    if (sortMode === "shopAsc") {
      const na = shopMap.get(a.shopId)?.name || "";
      const nb = shopMap.get(b.shopId)?.name || "";
      const c = na.localeCompare(nb, "ja");
      if (c !== 0) return c;
      return (b.date || "").localeCompare(a.date || "");
    }
    const dCmp = (b.date || "").localeCompare(a.date || "");
    if (dCmp !== 0) return dCmp;
    return (b.updatedAt || 0) - (a.updatedAt || 0);
  });

  $("ramenFilteredCount").textContent = `全 ${filtered.length} 杯`;

  const area = $("ramenContentArea");
  if (!validEntries.length) {
    area.innerHTML = `
      <div class="empty-box">
        <div class="empty-icon">麺</div>
        <div class="empty-title">まだラーメンが記録されていません</div>
        <div class="empty-desc">「店舗一覧」から店舗を選んで食べたラーメンを記録しましょう。</div>
        <div class="empty-actions">
          <button type="button" class="btn-danger-solid" id="goShopsFromRamenBtn">店舗一覧へ移動</button>
        </div>
      </div>
    `;
    $("goShopsFromRamenBtn").addEventListener("click", () => handlers.onSwitchTab("shops"));
    return;
  }

  if (!filtered.length) {
    area.innerHTML = `
      <div class="empty-box">
        <div class="empty-title">一致するラーメンが見つかりません</div>
        <div class="empty-desc">検索キーワードやユーザー・タグの絞り込みを変えてみてください。</div>
      </div>
    `;
    return;
  }

  area.innerHTML = `<div class="entries">${filtered
    .map((en) => renderEntryCardHtml(en, true))
    .join("")}</div>`;

  bindEntryCardActions(area, handlers);
}

export function renderRankingView(handlers) {
  $("rankModeTagBtn").classList.toggle("active", state.rankMode === "tag");
  $("rankModeItemBtn").classList.toggle("active", state.rankMode === "item");
  $("rankTagControls").style.display = state.rankMode === "tag" ? "flex" : "none";
  $("rankItemControls").style.display = state.rankMode === "item" ? "flex" : "none";

  const shopMap = new Map(state.shops.map((s) => [s.id, s]));
  const validEntries = state.entries.filter((e) => shopMap.has(e.shopId));
  const area = $("rankingContentArea");

  if (!state.shops.length) {
    area.innerHTML = `
      <div class="empty-box">
        <div class="empty-icon">🏆</div>
        <div class="empty-title">ランキング表示するデータがまだありません</div>
        <div class="empty-desc">店舗とラーメンを記録すると、タグ別・項目別ランキングが自動で作られます。</div>
      </div>
    `;
    return;
  }

  if (state.rankMode === "tag") {
    const tagSel = $("rankTagSelect");
    const prevVal = tagSel.value;
    const { areas, categories } = getGroupedTagsForRanking();

    const validValues = new Set(["__ALL__"]);
    areas.forEach(([t]) => validValues.add(`area:${t}`));
    categories.forEach(([t]) => validValues.add(`cat:${t}`));

    const areaGroupHtml = areas.length
      ? `<optgroup label="エリア別">${areas
          .map(([t, cnt]) => `<option value="area:${escapeHtml(t)}">#${escapeHtml(t)} (${cnt})</option>`)
          .join("")}</optgroup>`
      : "";

    const catGroupHtml = categories.length
      ? `<optgroup label="分類別">${categories
          .map(([t, cnt]) => `<option value="cat:${escapeHtml(t)}">#${escapeHtml(t)} (${cnt})</option>`)
          .join("")}</optgroup>`
      : "";

    tagSel.innerHTML =
      `<option value="__ALL__">すべてのタグ</option>` +
      areaGroupHtml +
      catGroupHtml;

    if (prevVal && validValues.has(prevVal)) {
      tagSel.value = prevVal;
    } else {
      tagSel.value = "__ALL__";
    }

    const chosen = tagSel.value;

    const matchedShops = state.shops
      .filter((s) => {
        if (chosen === "__ALL__") return true;
        if (chosen.startsWith("area:")) {
          const targetTag = chosen.slice(5).toLowerCase();
          return getShopCombinedAreaTags(s).some((t) => t.toLowerCase() === targetTag);
        }
        if (chosen.startsWith("cat:")) {
          const targetTag = chosen.slice(4).toLowerCase();
          return getShopRamenCategoryTags(s.id).some((t) => t.toLowerCase() === targetTag);
        }
        return true;
      })
      .map((s) => ({
        shop: s,
        avg: getShopAvgScore(s.id),
        count: getShopEntries(s.id).length,
        latestDate: getShopLatestDate(s.id)
      }))
      .filter((item) => item.avg !== null)
      .sort((a, b) => {
        if (b.avg !== a.avg) return b.avg - a.avg;
        if (b.count !== a.count) return b.count - a.count;
        return (a.shop.name || "").localeCompare(b.shop.name || "", "ja");
      });

    if (!matchedShops.length) {
      area.innerHTML = `
        <div class="empty-box">
          <div class="empty-title">該当する店舗ランキングがありません</div>
          <div class="empty-desc">このタグが付いた店舗のラーメン記録を追加すると順位が表示されます。</div>
        </div>
      `;
      return;
    }

    const top3 = matchedShops.slice(0, 3);
    const rest = matchedShops.slice(3);

    const top3Html = `<div class="top3-grid">${top3
      .map((item, idx) =>
        renderLaunchpadCardHtml({
          rank: idx + 1,
          photo: item.shop.photo || "",
          title: item.shop.name,
          subText: item.shop.area || `${item.count}杯記録`,
          scoreText: `${item.avg}点`,
          isStar: false,
          shopId: item.shop.id
        })
      )
      .join("")}</div>`;

    const restHtml = rest.length
      ? `<div class="entries">${rest
          .map((item, idx) =>
            renderListRankCardHtml({
              rank: idx + 4,
              title: item.shop.name,
              subHtml: `
                ${item.shop.area ? `<span>${escapeHtml(item.shop.area)}</span>` : ""}
                <span>${item.count}杯記録</span>
                ${item.latestDate ? `<span>最終 ${escapeHtml(item.latestDate)}</span>` : ""}
              `,
              scoreText: `${item.avg}点`,
              subScoreText: "店舗評価",
              isStar: false,
              shopId: item.shop.id
            })
          )
          .join("")}</div>`
      : "";

    area.innerHTML = top3Html + restHtml;

    area.querySelectorAll("[data-rank-shop]").forEach((el) =>
      el.addEventListener("click", () => handlers.onOpenShopDetail(el.dataset.rankShop))
    );
    return;
  }

  const itemSel = $("rankItemSelect");
  const prevItem = itemSel.value;
  const allItems = getAllRatingItemsForRanking(validEntries);

  itemSel.innerHTML = allItems
    .map(([lbl, cnt]) => `<option value="${escapeHtml(lbl)}">${escapeHtml(lbl)}（${cnt}件）</option>`)
    .join("");

  if (prevItem && allItems.some(([lbl]) => lbl === prevItem)) {
    itemSel.value = prevItem;
  } else if (allItems.length) {
    itemSel.value = allItems[0][0];
  }

  const chosenItem = itemSel.value;
  const rankedByItem = getAverageRankedByItem(validEntries, shopMap, chosenItem);

  if (!rankedByItem.length) {
    area.innerHTML = `
      <div class="empty-box">
        <div class="empty-title">「${escapeHtml(chosenItem)}」の評価記録がまだありません</div>
        <div class="empty-desc">ラーメン記録画面で「${escapeHtml(chosenItem)}」の評価を付けるとランキングに表示されます。</div>
      </div>
    `;
    return;
  }

  const top3 = rankedByItem.slice(0, 3);
  const rest = rankedByItem.slice(3);

  const top3Html = `<div class="top3-grid">${top3
    .map((row, idx) =>
      renderLaunchpadCardHtml({
        rank: idx + 1,
        photo: row.photo || "",
        title: row.ramenName,
        subText: `${row.shop?.name || ""} · ${row.count}件平均`,
        scoreText: `★ ${formatRating(row.avgStar)}`,
        isStar: true,
        shopId: row.shop?.id || ""
      })
    )
    .join("")}</div>`;

  const restHtml = rest.length
    ? `<div class="entries">${rest
        .map(
          (row, idx) =>
            renderListRankCardHtml({
              rank: idx + 4,
              title: row.ramenName,
              subHtml: `
                ${row.shop ? `<button type="button" class="entry-shop-link" data-rank-shop="${escapeHtml(row.shop.id)}">${escapeHtml(row.shop.name)}</button>` : ""}
                <span>${row.count}件の平均</span>
                ${row.avgScore >= 0 ? `<span>平均 ${row.avgScore}点</span>` : ""}
                ${row.latestDate ? `<span>最終 ${escapeHtml(row.latestDate)}</span>` : ""}
              `,
              scoreText: `★ ${formatRating(row.avgStar)}`,
              subScoreText: `${chosenItem}平均`,
              isStar: true,
              shopId: row.shop?.id || ""
            })
        )
        .join("")}</div>`
    : "";

  area.innerHTML = top3Html + restHtml;

  area.querySelectorAll("[data-rank-shop]").forEach((el) =>
    el.addEventListener("click", () => {
      if (el.dataset.rankShop) handlers.onOpenShopDetail(el.dataset.rankShop);
    })
  );
}

export function renderShopListView(handlers) {
  const rawQ = $("searchInput").value || "";
  handlers.onUpdateSearchClearButtons();
  populateGroupedTagSelect($("shopTagSelect"), rawQ);
  renderShopQuickFilterStrip($("shopQuickFilterStrip"), rawQ, handlers);

  const q = rawQ.trim().toLowerCase();
  const sortMode = $("sortSelect").value;

  let filtered = state.shops.filter((shop) => {
    if (!q) return true;
    if (isHeartQuery(q)) {
      return isShopHeart(shop, state.activeUserName);
    }
    if (isGoodQuery(q)) {
      return state.entries.some((e) => e.shopId === shop.id && isEntryGood(e, state.activeUserName));
    }
    const shopMatch =
      (shop.name || "").toLowerCase().includes(q) ||
      (shop.area || "").toLowerCase().includes(q) ||
      (shop.memo || "").toLowerCase().includes(q) ||
      getShopCombinedAreaTags(shop).some((t) => t.toLowerCase().includes(q));
    const entryMatch = state.entries.some(
      (e) =>
        e.shopId === shop.id &&
        ((e.ramenName || "").toLowerCase().includes(q) ||
          (e.memo || "").toLowerCase().includes(q) ||
          normalizeTags(e.tags)
            .filter((t) => !isSpecialBadgeTag(t))
            .some((t) => t.toLowerCase().includes(q)))
    );
    return shopMatch || entryMatch;
  });

  filtered.sort((a, b) => {
    if (sortMode === "scoreDesc") {
      const sa = getShopAvgScore(a.id) ?? -1;
      const sb = getShopAvgScore(b.id) ?? -1;
      if (sb !== sa) return sb - sa;
      return (a.name || "").localeCompare(b.name || "", "ja");
    }
    if (sortMode === "recentDesc") {
      const da = getShopLatestDate(a.id);
      const db = getShopLatestDate(b.id);
      if (db !== da) return db.localeCompare(da);
      return (b.createdAt || 0) - (a.createdAt || 0);
    }
    if (sortMode === "countDesc") {
      const ca = getShopEntries(a.id).length;
      const cb = getShopEntries(b.id).length;
      if (cb !== ca) return cb - ca;
      return (a.name || "").localeCompare(b.name || "", "ja");
    }
    return (a.name || "").localeCompare(b.name || "", "ja");
  });

  $("filteredCount").textContent = `全 ${filtered.length} 店舗`;

  const area = $("contentArea");
  if (!state.shops.length) {
    area.innerHTML = `
      <div class="empty-box">
        <div class="empty-icon">麺</div>
        <div class="empty-title">まだ店舗が登録されていません</div>
        <div class="empty-desc">行った店舗を登録して、店舗ごとの評価やラーメン記録を管理しましょう。</div>
        <div class="empty-actions">
          <button type="button" class="btn-danger-solid" id="emptyAddShopBtn">＋ 最初の店舗を登録</button>
          <button type="button" class="btn-secondary" id="sampleDataBtn">サンプルデータを試す</button>
        </div>
      </div>
    `;
    $("emptyAddShopBtn").addEventListener("click", () => handlers.onOpenShopModal());
    $("sampleDataBtn").addEventListener("click", handlers.onInsertSampleData);
    return;
  }

  if (!filtered.length) {
    area.innerHTML = `
      <div class="empty-box">
        <div class="empty-title">一致する店舗が見つかりません</div>
        <div class="empty-desc">検索キーワードやタグを変えてみてください。</div>
      </div>
    `;
    return;
  }

  area.innerHTML = "";
  const listEl = document.createElement("div");
  listEl.className = "shop-list";

  for (const shop of filtered) {
    const sEntries = getShopEntries(shop.id);
    const avg = getShopAvgScore(shop.id);
    const pref = getShopPrefecture(shop);
    const areaTags = getShopCombinedAreaTags(shop);
    const catTags = getShopRamenCategoryTags(shop.id);
    const allowEdit = isGuestUser() || canEditInfo(shop);
    const allowDel = isGuestUser() || canDeleteItem(shop);

    const card = document.createElement("article");
    card.className = "shop-card";
    card.innerHTML = `
      <div class="shop-header">
        <div class="shop-main-info">
          <div class="shop-three-lines">
            <div class="shop-title-row">
              <button type="button" class="shop-name-btn" data-open-shop="${escapeHtml(shop.id)}">
                <span>${escapeHtml(shop.name)}</span>
                <span class="shop-name-arrow">›</span>
              </button>
              ${renderShopFavToggleBtnHtml(shop)}
              ${renderExtLinkIconHtml(shop.url)}
            </div>
            ${renderAddressHtml(shop.area)}
            <div class="shop-tag-mount"></div>
          </div>
          ${renderShopSidePhotoHtml(shop.photo, shop.name)}
        </div>
        <div class="shop-score-box">
          <div class="shop-score">${avg !== null ? `${avg}点` : "—"}</div>
          <div class="shop-count">${sEntries.length}杯記録</div>
        </div>
      </div>
      ${shop.memo ? `<div class="shop-memo">${escapeHtml(shop.memo)}</div>` : ""}
      <div class="shop-actions">
        <button type="button" class="btn-secondary" data-open-shop="${escapeHtml(shop.id)}">ラーメン一覧（${sEntries.length}）</button>
        <button type="button" class="btn-primary" data-add-entry="${escapeHtml(shop.id)}">＋ 記録</button>
        ${allowEdit ? `<button type="button" class="btn-ghost" data-edit-shop="${escapeHtml(shop.id)}">編集</button>` : ""}
        ${allowDel ? `<button type="button" class="btn-ghost" data-del-shop="${escapeHtml(shop.id)}">削除</button>` : ""}
      </div>
    `;

    const tagMount = card.querySelector(".shop-tag-mount");
    renderShopSeparateTagGroupsHtml(tagMount, shop.id, pref, areaTags, catTags, handlers);

    card.querySelectorAll("[data-toggle-fav]").forEach((btn) =>
      btn.addEventListener("click", () => handlers.onToggleFavorite(btn.dataset.toggleFav))
    );
    card.querySelectorAll("[data-open-shop]").forEach((btn) =>
      btn.addEventListener("click", () => handlers.onOpenShopDetail(btn.dataset.openShop))
    );
    card.querySelectorAll("[data-add-entry]").forEach((btn) =>
      btn.addEventListener("click", () => handlers.onOpenEntryModal(btn.dataset.addEntry, null))
    );
    const editBtn = card.querySelector("[data-edit-shop]");
    if (editBtn) editBtn.addEventListener("click", () => handlers.onOpenShopModal(shop));
    const delBtn = card.querySelector("[data-del-shop]");
    if (delBtn) delBtn.addEventListener("click", () => handlers.onDeleteShop(shop.id));

    listEl.appendChild(card);
  }

  area.appendChild(listEl);
}
