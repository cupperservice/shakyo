import type { Ruling, Stroke } from "./handwriting";

const API_BASE = "/api";

// トークンはブラウザに置かない。ログインすると backend がセッション ID を HttpOnly の Cookie に置き、
// ブラウザはそれを自動で送る。JavaScript からは Cookie もトークンも読めない（XSS で持ち出されないように）

// 以前は sessionStorage にトークンを置いていた。残っていれば消す
const LEGACY_TOKEN_KEYS = ["accessToken", "refreshToken"];

function removeLegacyTokens(): void {
  try {
    for (const key of LEGACY_TOKEN_KEYS) sessionStorage.removeItem(key);
  } catch {
    // ストレージを使えない設定のブラウザでは、残っているものもない
  }
}

if (typeof window !== "undefined") removeLegacyTokens();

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

function goToLogin(): void {
  window.location.href = "/login";
}

/**
 * 認証つきで API を呼ぶ（Cookie はブラウザが付ける）。アクセストークンの取り直しは backend が行うので、
 * 401 はセッションが切れたということ。ログイン画面へ戻す
 */
async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined) headers.set("Content-Type", "application/json");

  const response = await fetch(`${API_BASE}${path}`, { ...init, headers });

  if (response.status === 401) {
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
  },

  /** セッションを消す。失敗しても、ログイン画面へ移す側の扱いは変わらない */
  async logout(): Promise<void> {
    try {
      await fetch(`${API_BASE}/auth/logout`, { method: "POST" });
    } catch {
      // backend に届かなければ Cookie は残るが、次に開いたときにログイン済みとして扱われるだけ
    }
  },

  /**
   * ログインしているか。Cookie は JavaScript から読めないので backend に聞く。
   * 401 のときだけ false にする。障害（503 など）でログイン画面へ移すと、ログインし直しても直らないため
   */
  async hasSession(): Promise<boolean> {
    try {
      const response = await fetch(`${API_BASE}/auth/session`);
      return response.status !== 401;
    } catch {
      return true;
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
  // ストリームの本文を fetch で送れないブラウザ（Safari）があるため、ArrayBuffer にしておく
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
