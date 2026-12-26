# DynamoDB・kappaas-blob のデータ構造

## DynamoDB

テーブル名: `shakyo`（環境変数 `DYNAMODB_TABLE_NAME`）。キーは `PK`（文字列）と `SK`（文字列）。GSI はない。

### 手書き（`USER#{userId}` / `WRITING#{id}`）

`userId` は kappaas-auth のアクセストークンの `sub`。`id` は ULID（時刻順に並ぶので、SK の降順が新しい順になる）。

| 属性 | 型 | 内容 |
| --- | --- | --- |
| `PK` | S | `USER#{userId}` |
| `SK` | S | `WRITING#{id}` |
| `id` | S | 手書きの ID（ULID） |
| `title` | S | タイトル。タイトルを入れられるようにする前に保存したものにはない |
| `width` | N | canvas の幅（px） |
| `height` | N | 全ページを合わせた高さ（px。`pageHeight` の倍数） |
| `pageHeight` | N | 1ページの高さ（px）。ページを分ける前に保存したものにはなく、全体で1ページ（`height` と同じ）として扱う |
| `ruling` | S | 罫線（`four-line` 4線・`lined` 横罫・`plain` 無地）。罫線を選べるようにする前に保存したものにはなく、4線として扱う |
| `createdAt` | S | 保存した日時（ISO 8601） |
| `updatedAt` | S | 最後に編集した日時（ISO 8601）。編集していなければない |
| `groupId` | S | 入っているグループの ID。未分類ならない。作るときに入れることもできる（一覧でグループを選んで新規作成したとき）。グループを移しても `updatedAt` は変えない |
| `strokesKey` | S | 筆跡の kappaas-blob のキー |
| `imageKey` | S | 画像の kappaas-blob のキー |

筆跡は大きくなりうる（DynamoDB のアイテムは 400KB まで）ので、kappaas-blob に置く。

### グループ（`USER#{userId}` / `GROUP#{id}`）

手書きをまとめるもの。1段だけで、グループの中にグループは作らない。1人 100 個まで。

| 属性 | 型 | 内容 |
| --- | --- | --- |
| `PK` | S | `USER#{userId}` |
| `SK` | S | `GROUP#{id}` |
| `id` | S | グループの ID（ULID） |
| `name` | S | 名前（50文字まで） |
| `createdAt` | S | 作った日時（ISO 8601） |

グループを消すときは、先に中の手書きの `groupId` を外して（未分類に戻して）から、グループを消す。途中で失敗しても、グループが残るだけで手書きは失われない。

## kappaas-blob（筆跡と画像）

筆跡と画像は kappaas-blob（S3 の保管サービス）に置く。S3 では kappaas-blob がキーの先頭に `shakyo/` を付けるので、下のキーは shakyo から見たもの。

| キー | 内容 |
| --- | --- |
| `writings/{userId}/{id}/strokes.json` | 筆跡。画の配列で、1画は `{ color, width, points }`（`points` は `{ x, y, t, p }` の配列）。JSON を gzip で縮めて置く（Content-Type `application/gzip`。数 MB の JSON が 1/8 ほどになる）。縮めるようにする前に保存したものは縮めていない JSON（`application/json`）のままで、読むときに先頭の2バイト（gzip は `1f 8b`）で見分ける。色と太さを選べるようにする前に保存したものは、1画が点の配列だけ。読むときに黒・中の形に直して返す（ファイルは書き換えない） |
| `writings/{userId}/{id}/image.png` | 1ページ目の画像（幅と `pageHeight` の半分。いまは 600×840。半分にする前に保存したものは 1200×1680）。一覧のサムネイルに使う。ブラウザには kappaas-blob が発行するプリサインド URL（15分）で見せる。画像がないときは `imageUrl` を空にする |

保存と編集では、`strokes.json` と `image.png` を同時に置く。編集すると同じキーに上書きする（古い版は残さない。縮めていなかった筆跡も、ここで縮めた形になる）。

保存は kappaas-blob → DynamoDB、削除は DynamoDB → kappaas-blob の順にする。途中で失敗しても、残るのは一覧に出ないファイルだけになる。
