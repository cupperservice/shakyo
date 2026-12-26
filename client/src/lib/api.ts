import type { Ruling, Stroke } from "./handwriting";

const API_BASE = "/api";

// トークンは kakeibon と同じく sessionStorage に置く（タブを閉じると破棄）
const ACCESS_TOKEN_KEY = "accessToken";
const REFRESH_TOKEN_KEY = "refreshToken";

interface TokenResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export const tokenManager = {
  getAccessToken: (): string | null => sessionStorage.getItem(ACCESS_TOKEN_KEY),
  getRefreshToken: (): string | null => sessionStorage.getItem(REFRESH_TOKEN_KEY),
  setTokens: (tokens: TokenResponse): void => {
    sessionStorage.setItem(ACCESS_TOKEN_KEY, tokens.accessToken);
    sessionStorage.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken);
  },
  clear: (): void => {
    sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    sessionStorage.removeItem(REFRESH_TOKEN_KEY);
  },
};

/** API がエラーを返した（status は HTTP ステータス） */
export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "ApiError";
  }
}

async function readError(response: Response): Promise<string> {
  try {
    const body = await response.json();
    if (typeof body?.error === "string") return body.error;
  } catch {
    // 本文が JSON でなければ、下の決まった文言にする
  }
  return "エラーが起きました。しばらくしてからやり直してください";
}

/** アクセストークンの残りがこれより短ければ、API を呼ぶ前に取り直す */
const REFRESH_MARGIN_MS = 60_000;

/** JWT の exp（ミリ秒）。読めなければ null（署名の検証は backend が行う。ここでは期限を見るだけ） */
function tokenExpiresAt(token: string): number | null {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(payload.length / 4) * 4, "="));
    const { exp } = JSON.parse(json) as { exp?: unknown };
    return typeof exp === "number" ? exp * 1000 : null;
  } catch {
    return null;
  }
}

/**
 * アクセストークン（15分）が切れている、または切れかけていれば、先に取り直す。
 * A4 一枚を書くと 15 分を超えることが多く、そのまま保存すると 401 が返り、数 MB の本文を送り直すことになるため
 */
async function refreshIfExpiring(): Promise<void> {
  const accessToken = tokenManager.getAccessToken();
  if (!accessToken) return;
  const expiresAt = tokenExpiresAt(accessToken);
  if (expiresAt !== null && expiresAt - Date.now() < REFRESH_MARGIN_MS) await tryRefresh();
}

// 同時に 401 が返っても、更新は1回だけにする
let refreshPromise: Promise<boolean> | null = null;

/** アクセストークン（15分で切れる）を、リフレッシュトークンで取り直す */
async function tryRefresh(): Promise<boolean> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const refreshToken = tokenManager.getRefreshToken();
      if (!refreshToken) return false;
      const response = await fetch(`${API_BASE}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });
      if (!response.ok) return false;
      tokenManager.setTokens(await response.json());
      return true;
    } catch {
      return false;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

function goToLogin(): void {
  tokenManager.clear();
  window.location.href = "/login";
}

/**
 * 認証つきで API を呼ぶ。401 が返ったらトークンを1回だけ取り直してやり直し、
 * それでもだめならログイン画面へ戻す。
 */
async function request<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  if (retry) await refreshIfExpiring();
  const headers = new Headers(init.headers);
  const accessToken = tokenManager.getAccessToken();
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  if (init.body !== undefined) headers.set("Content-Type", "application/json");

  const response = await fetch(`${API_BASE}${path}`, { ...init, headers });

  if (response.status === 401) {
    if (retry && (await tryRefresh())) return request<T>(path, init, false);
    goToLogin();
    throw new ApiError("ログインし直してください", 401);
  }
  if (!response.ok) {
    throw new ApiError(await readError(response), response.status);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const authApi = {
  async login(email: string, password: string): Promise<void> {
    const response = await fetch(`${API_BASE}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!response.ok) {
      throw new ApiError(await readError(response), response.status);
    }
    tokenManager.setTokens(await response.json());
  },

  /** kappaas-auth のリフレッシュトークンを無効にする。失敗しても手元のトークンは捨てる */
  async logout(): Promise<void> {
    const accessToken = tokenManager.getAccessToken();
    const refreshToken = tokenManager.getRefreshToken();
    tokenManager.clear();
    if (!accessToken || !refreshToken) return;
    try {
      await fetch(`${API_BASE}/auth/logout`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ refreshToken }),
      });
    } catch {
      // 手元のトークンはもう捨てたので、ログアウトの扱いは変わらない
    }
  },
};

export interface WritingSummary {
  id: string;
  /** タイトル。タイトルを入れる前に保存したものは null */
  title: string | null;
  width: number;
  /** 全ページを合わせた高さ */
  height: number;
  /** 1ページの高さ。画像（imageUrl）は1ページ目 */
  pageHeight: number;
  /** 罫線。罫線を選べるようにする前に保存したものは four-line */
  ruling: Ruling;
  createdAt: string;
  /** 最後に編集した日時。編集していなければ null */
  updatedAt: string | null;
  /** 入っているグループの ID。未分類なら null */
  groupId: string | null;
  imageUrl: string;
}

export interface WritingDetail extends WritingSummary {
  strokes: Stroke[];
}

/** 保存・編集で送る手書き（編集では、送ったもので置き換える） */
export interface WritingInput {
  title: string;
  width: number;
  height: number;
  pageHeight: number;
  ruling: Ruling;
  /** 新しく作るときに入れるグループ。編集では使わない（グループはそのまま） */
  groupId?: string | null;
  strokes: Stroke[];
  image: string;
}

/**
 * 手書きの本文（筆跡の JSON は数 MB になる）を gzip で縮める。1/5 ほどになり、送る時間が短くなる。
 * CompressionStream がないブラウザでは縮めずに送る（backend はどちらも受け取る）
 */
async function writingBody(input: WritingInput): Promise<{ body: BodyInit; headers: HeadersInit }> {
  const json = JSON.stringify(input);
  if (typeof CompressionStream === "undefined") return { body: json, headers: {} };
  const compressed = new Blob([json]).stream().pipeThrough(new CompressionStream("gzip"));
  // 401 で送り直すときにも使えるよう、ストリームではなく ArrayBuffer にしておく
  return { body: await new Response(compressed).arrayBuffer(), headers: { "Content-Encoding": "gzip" } };
}

export const writingsApi = {
  async list(): Promise<WritingSummary[]> {
    return (await request<{ writings: WritingSummary[] }>("/writings")).writings;
  },
  async get(id: string): Promise<WritingDetail> {
    return (await request<{ writing: WritingDetail }>(`/writings/${encodeURIComponent(id)}`)).writing;
  },
  async create(input: WritingInput): Promise<WritingSummary> {
    return (
      await request<{ writing: WritingSummary }>("/writings", { method: "POST", ...(await writingBody(input)) })
    ).writing;
  },
  async update(id: string, input: WritingInput): Promise<WritingSummary> {
    return (
      await request<{ writing: WritingSummary }>(`/writings/${encodeURIComponent(id)}`, {
        method: "PUT",
        ...(await writingBody(input)),
      })
    ).writing;
  },
  /** グループに入れる（null なら未分類に戻す）。更新日時は変わらない */
  async move(id: string, groupId: string | null): Promise<WritingSummary> {
    return (
      await request<{ writing: WritingSummary }>(`/writings/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ groupId }),
      })
    ).writing;
  },
  async remove(id: string): Promise<void> {
    await request<void>(`/writings/${encodeURIComponent(id)}`, { method: "DELETE" });
  },
};

/** 手書きをまとめるグループ（1段だけ） */
export interface Group {
  id: string;
  name: string;
  createdAt: string;
}

export const groupsApi = {
  /** 名前順 */
  async list(): Promise<Group[]> {
    return (await request<{ groups: Group[] }>("/groups")).groups;
  },
  async create(name: string): Promise<Group> {
    return (
      await request<{ group: Group }>("/groups", { method: "POST", body: JSON.stringify({ name }) })
    ).group;
  },
  async rename(id: string, name: string): Promise<Group> {
    return (
      await request<{ group: Group }>(`/groups/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ name }),
      })
    ).group;
  },
  /** 中の手書きは未分類に戻る */
  async remove(id: string): Promise<void> {
    await request<void>(`/groups/${encodeURIComponent(id)}`, { method: "DELETE" });
  },
};
