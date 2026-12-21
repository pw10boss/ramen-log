import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
  getFirestore,
  collection,
  addDoc,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  writeBatch,
  runTransaction,
  serverTimestamp,
  updateDoc
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDzs2Lrcsfzsn-lWa6vBMGjOOfbxSdLX-w",
  authDomain: "ramen-log-sync.firebaseapp.com",
  projectId: "ramen-log-sync",
  storageBucket: "ramen-log-sync.firebasestorage.app",
  messagingSenderId: "314024116439",
  appId: "1:314024116439:web:c40cec24d4cf535ab0f092",
  measurementId: "G-J0PQXG53GT"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);

export const USERS_COL = "ramen_users";
export const SHOPS_COL = "ramen_shops";
export const ENTRIES_COL = "ramen_entries";
export const FAVORITES_COL = "ramen_favorites";
export const BUG_REPORTS_COL = "ramen_bug_reports";

export function subscribeUsers({
  normalizeAccountName,
  normalizePassword,
  getDefaultUsers,
  getActiveUserName,
  setActiveUserName,
  MASTER_NAME,
  DEFAULT_MASTER_PASSWORD,
  TEST_USER_NAME,
  DEFAULT_TEST_PASSWORD,
  GUEST_NAME,
  setSyncState,
  onUsersUpdated
}) {
  let usersLoadedFromFirestore = false;

  onSnapshot(
    collection(db, USERS_COL),
    async (snap) => {
      let nextUsers = [];
      if (snap.empty && !usersLoadedFromFirestore) {
        usersLoadedFromFirestore = true;
        nextUsers = getDefaultUsers();
      } else {
        usersLoadedFromFirestore = true;

        const map = new Map();
        for (const d of snap.docs) {
          const data = d.data();
          const cleanName = normalizeAccountName(data?.name || d.id.replace(/^user_/, ""));
          const isM = cleanName === MASTER_NAME;
          const fallbackPw = isM
            ? DEFAULT_MASTER_PASSWORD
            : cleanName === TEST_USER_NAME
            ? DEFAULT_TEST_PASSWORD
            : "0000";
          const pw = normalizePassword(data?.password ?? data?.pin, fallbackPw);
          const item = {
            docId: d.id,
            name: cleanName,
            password: pw,
            avatar: data?.avatar || "",
            isMaster: isM,
            order: typeof data?.order === "number" ? data.order : 99
          };
          const prev = map.get(cleanName);
          if (!prev || isM) {
            map.set(cleanName, item);
          }
        }

        if (!map.has(MASTER_NAME)) {
          map.set(MASTER_NAME, {
            docId: `user_${encodeURIComponent(MASTER_NAME)}`,
            name: MASTER_NAME,
            password: DEFAULT_MASTER_PASSWORD,
            avatar: "",
            isMaster: true,
            order: 1
          });
        }

        nextUsers = Array.from(map.values()).sort((a, b) => {
          if (a.isMaster && !b.isMaster) return -1;
          if (!a.isMaster && b.isMaster) return 1;
          if (a.order !== b.order) return a.order - b.order;
          return a.name.localeCompare(b.name, "ja");
        });
      }

      const activeUserName = normalizeAccountName(getActiveUserName());
      if (
        activeUserName !== GUEST_NAME &&
        !nextUsers.some((u) => u.name === activeUserName)
      ) {
        setActiveUserName(GUEST_NAME);
      }

      setSyncState("Firestore同期済み", false);
      onUsersUpdated(nextUsers);
    },
    (err) => {
      console.error(err);
      setSyncState("同期エラー", true);
    }
  );
}

export function subscribeCollections(options) {
  const {
    normalizeAccountName,
    rebuildFavoriteSet,
    setSyncState,
    onShopsUpdated,
    onFavoritesUpdated,
    onEntriesUpdated,
    onBugReportsUpdated
  } = options;
  subscribeUsers(options);
  onSnapshot(
    collection(db, SHOPS_COL),
    (snap) => {
      const nextShops = snap.docs.map((d) => {
        const data = d.data();
        const owner = normalizeAccountName(data?.createdBy);
        const cleanShop = {
          id: d.id,
          ...data,
          createdBy: owner
        };
        delete cleanShop.heart;
        delete cleanShop.favoritesByUser;
        return cleanShop;
      });
      setSyncState("Firestore同期済み", false);
      onShopsUpdated(nextShops);
    },
    (err) => {
      console.error(err);
      setSyncState("同期エラー", true);
    }
  );

  onSnapshot(
    collection(db, FAVORITES_COL),
    (snap) => {
      const nextFavorites = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userName: normalizeAccountName(data?.userName),
          shopId: String(data?.shopId || ""),
          createdAt: data?.createdAt || 0
        };
      });
      rebuildFavoriteSet(nextFavorites);
      setSyncState("Firestore同期済み", false);
      onFavoritesUpdated(nextFavorites);
    },
    (err) => {
      console.error(err);
      setSyncState("同期エラー", true);
    }
  );

  onSnapshot(
    collection(db, ENTRIES_COL),
    (snap) => {
      const nextEntries = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ...data,
          createdBy: normalizeAccountName(data?.createdBy)
        };
      });
      setSyncState("Firestore同期済み", false);
      onEntriesUpdated(nextEntries);
    },
    (err) => {
      console.error(err);
      setSyncState("同期エラー", true);
    }
  );

  onSnapshot(
    collection(db, BUG_REPORTS_COL),
    (snap) => {
      const reports = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data?.title || ""),
          description: String(data?.description || ""),
          reproductionSteps: String(data?.reproductionSteps || ""),
          expectedBehavior: String(data?.expectedBehavior || ""),
          reporter: String(data?.reporter || ""),
          appId: String(data?.appId || ""),
          appVersion: String(data?.appVersion || ""),
          status: String(data?.status || "new"),
          reportedAt: data?.reportedAt?.toMillis?.() || 0
        };
      });
      onBugReportsUpdated(reports);
    },
    (err) => {
      console.error(err);
      setSyncState("同期エラー", true);
    }
  );
}

export async function createBugReport(payload) {
  await addDoc(collection(db, BUG_REPORTS_COL), {
    ...payload,
    status: "new",
    reportedAt: serverTimestamp()
  });
}

export async function setBugReportStatus(reportId, status) {
  await updateDoc(doc(db, BUG_REPORTS_COL, reportId), { status });
}

export async function createUserDoc(docId, payload) {
  const userRef = doc(db, USERS_COL, docId);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(userRef);
    if (snapshot.exists()) {
      const error = new Error("Username already exists");
      error.code = "username-already-exists";
      throw error;
    }
    transaction.set(userRef, payload);
  });
}

export async function deleteUserDoc(docId) {
  await deleteDoc(doc(db, USERS_COL, docId));
}

export async function saveShopDoc(id, payload) {
  await setDoc(doc(db, SHOPS_COL, id), payload);
}

export async function deleteShopCascade(shopId, relatedEntries, relatedFavorites) {
  const batch = writeBatch(db);
  batch.delete(doc(db, SHOPS_COL, shopId));
  relatedEntries.forEach((en) => batch.delete(doc(db, ENTRIES_COL, en.id)));
  relatedFavorites.forEach((fav) => batch.delete(doc(db, FAVORITES_COL, fav.id)));
  await batch.commit();
}

export async function saveEntryDoc(id, payload) {
  await setDoc(doc(db, ENTRIES_COL, id), payload);
}

export async function deleteEntryDoc(entryId) {
  await deleteDoc(doc(db, ENTRIES_COL, entryId));
}

export async function setFavoriteDoc(favDocId, payload) {
  await setDoc(doc(db, FAVORITES_COL, favDocId), payload);
}

export async function deleteFavoriteDoc(favDocId) {
  await deleteDoc(doc(db, FAVORITES_COL, favDocId));
}

export async function saveSampleDataBatch(masterName) {
  const batch = writeBatch(db);
  const s1 = "sample_shop_1";
  const s2 = "sample_shop_2";
  batch.set(doc(db, SHOPS_COL, s1), {
    id: s1,
    name: "中華そば 鎌倉亭",
    area: "神奈川県鎌倉市小町",
    url: "",
    tags: ["神奈川県", "鎌倉駅"],
    photo: "",
    memo: "煮干しと鶏のWスープ。昼時は回転が速い。",
    createdBy: masterName,
    createdAt: Date.now() - 20000,
    updatedAt: Date.now()
  });
  batch.set(doc(db, SHOPS_COL, s2), {
    id: s2,
    name: "麺処 大船軒",
    area: "神奈川県鎌倉市大船",
    url: "",
    tags: ["神奈川県", "大船駅"],
    photo: "",
    memo: "自家製中太麺。味玉トッピングが好相性。",
    createdBy: masterName,
    createdAt: Date.now() - 10000,
    updatedAt: Date.now()
  });
  batch.set(doc(db, ENTRIES_COL, "sample_entry_1"), {
    id: "sample_entry_1",
    shopId: s1,
    ramenName: "特製中華そば",
    goodsByUser: { [masterName]: true },
    date: new Date().toISOString().slice(0, 10),
    score: 88,
    ratings: [
      { id: "soup", label: "スープ", value: 4.5, fixed: true },
      { id: "noodle", label: "麺", value: 4.2, fixed: true },
      { id: "c1", label: "チャーシュー", value: 4.6, fixed: false }
    ],
    tags: ["醤油", "中華そば"],
    memo: "後味すっきりなのに旨味がしっかり残る。",
    photo: "",
    createdBy: masterName,
    updatedAt: Date.now()
  });
  batch.set(doc(db, ENTRIES_COL, "sample_entry_2"), {
    id: "sample_entry_2",
    shopId: s2,
    ramenName: "味玉醤油らーめん",
    goodsByUser: {},
    date: new Date().toISOString().slice(0, 10),
    score: 84,
    ratings: [
      { id: "soup", label: "スープ", value: 4.0, fixed: true },
      { id: "noodle", label: "麺", value: 4.7, fixed: true },
      { id: "c2", label: "味玉", value: 4.4, fixed: false }
    ],
    tags: ["醤油"],
    memo: "もちもちした麺の食感が心地よい。",
    photo: "",
    createdBy: masterName,
    updatedAt: Date.now()
  });
  await batch.commit();
}
