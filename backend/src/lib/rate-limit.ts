/**
 * 決まった時間の中の回数を、鍵（IP アドレスなど）ごとに数えて制限する。
 * メモリの中だけで数えるので、Pod ごとの制限になり、再起動で 0 に戻る
 */
export class RateLimiter {
  private readonly windows = new Map<string, { startedAt: number; count: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    /** 覚えておく鍵の数の上限（鍵を変えながら送られても、メモリを使い切らないように） */
    private readonly maxKeys = 10_000
  ) {}

  /** 1回分を数え、上限を超えていなければ true */
  allow(key: string, now: number = Date.now()): boolean {
    const current = this.windows.get(key);
    if (current && now - current.startedAt < this.windowMs) {
      current.count += 1;
      return current.count <= this.limit;
    }
    // Map は入れた順に並ぶので、入れ直して新しい順を保ち、古いものから捨てる
    this.windows.delete(key);
    if (this.windows.size >= this.maxKeys) {
      const oldest = this.windows.keys().next();
      if (!oldest.done) this.windows.delete(oldest.value);
    }
    this.windows.set(key, { startedAt: now, count: 1 });
    return true;
  }

  clear(): void {
    this.windows.clear();
  }
}
