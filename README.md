# CloudFront + EC2 + Aurora WordPress CDK

AWS CDK を使用して WordPress サイトを構築するインフラストラクチャコードです。Aurora MySQL Serverless v2、EC2、CloudFront を組み合わせた高可用性でスケーラブルな WordPress 環境を提供します。

## 🏗️ アーキテクチャ

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   CloudFront    │    │   EC2 Instance  │    │ Aurora MySQL    │
│     (CDN)       │◄──►│   (WordPress)   │◄──►│   Serverless    │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         │                       │                       │
    ┌────▼────┐            ┌────▼────┐            ┌────▼────┐
    │ Route53 │            │   VPC   │            │ Secrets │
    │ (Optional)│          │         │            │ Manager │
    └─────────┘            └─────────┘            └─────────┘
```

## ✨ 主な機能

- **🚀 Aurora MySQL Serverless v2**: 自動スケーリングとコスト最適化
- **🌐 CloudFront CDN**: 高速配信とセキュリティ強化
- **🖥️ EC2 WordPress**: カスタマイズ可能な WordPress 環境
- **🔐 IAM 統合**: セキュアな権限管理
- **🛡️ VPC 分離**: ネットワークセキュリティ
- **📊 バックアップ**: Aurora 自動バックアップ
- **🔧 環境別設定**: 開発/ステージング/本番環境対応

## 📋 前提条件

- Node.js 18 以上
- AWS CLI が設定済み
- AWS CDK CLI がインストール済み
- TypeScript の基本知識

## 🚀 セットアップ

### 1. リポジトリのクローン

```bash
git clone <repository-url>
cd CloudFrontEc2AuroraWP_CDK
```

### 2. 依存関係のインストール

```bash
npm install
```

### 3. 環境設定

```bash
# 環境設定テンプレートをコピー
cp env.template .env

# .envファイルを編集して設定をカスタマイズ
nano .env
```

### 4. CDK ブートストラップ（初回のみ）

```bash
cdk bootstrap
```

### 5. デプロイ

```bash
# 開発環境
npm run build
cdk deploy

# 本番環境
ENVIRONMENT=production cdk deploy
```

## ⚙️ 設定オプション

### 基本設定

| 環境変数      | デフォルト    | 説明                                   |
| ------------- | ------------- | -------------------------------------- |
| `ENVIRONMENT` | `development` | 環境（development/staging/production） |
| `AWS_REGION`  | `us-east-1`   | AWS リージョン                         |

### VPC 設定

| 環境変数           | デフォルト | 説明                                    |
| ------------------ | ---------- | --------------------------------------- |
| `CREATE_NEW_VPC`   | `false`    | 新規 VPC 作成（true/false）             |
| `VPC_ID`           | -          | 既存 VPC ID（空の場合はデフォルト VPC） |
| `VPC_MAX_AZS`      | `2`        | 最大 AZ 数                              |
| `VPC_NAT_GATEWAYS` | `1`        | NAT ゲートウェイ数                      |

### Aurora 設定

| 環境変数                | デフォルト  | 説明                 |
| ----------------------- | ----------- | -------------------- |
| `DATABASE_NAME`         | `wordpress` | データベース名       |
| `MASTER_USERNAME`       | `admin`     | マスターユーザー名   |
| `MIN_CAPACITY`          | `0.5`       | 最小 ACU             |
| `MAX_CAPACITY`          | `2.0`       | 最大 ACU             |
| `AUTO_PAUSE`            | `true`      | 自動一時停止         |
| `ENABLE_BACKUP`         | `true`      | バックアップ有効     |
| `BACKUP_RETENTION_DAYS` | `7`         | バックアップ保持日数 |

### EC2 設定

| 環境変数          | デフォルト          | 説明               |
| ----------------- | ------------------- | ------------------ |
| `INSTANCE_TYPE`   | `t3.micro`          | インスタンスタイプ |
| `CREATE_KEY_PAIR` | `true`              | キーペア作成       |
| `KEY_PAIR_NAME`   | `wordpress-keypair` | キーペア名         |
| `ALLOWED_CIDR`    | `0.0.0.0/0`         | 許可 CIDR          |

### CloudFront 設定

| 環境変数             | デフォルト        | 説明             |
| -------------------- | ----------------- | ---------------- |
| `CUSTOM_DOMAIN_NAME` | -                 | カスタムドメイン |
| `CERTIFICATE_ARN`    | -                 | SSL 証明書 ARN   |
| `PRICE_CLASS`        | `PRICE_CLASS_100` | 価格クラス       |

### WordPress 設定

| 環境変数         | デフォルト   | 説明                    |
| ---------------- | ------------ | ----------------------- |
| `WP_DB_USER`     | `wp_user`    | WordPress DB ユーザー   |
| `WP_DB_PASSWORD` | `WpPass123!` | WordPress DB パスワード |

## 🧪 テスト

```bash
# 全テスト実行
npm test

# 単体テスト
npm run test:unit

# 統合テスト
npm run test:integration

# コンストラクトテスト
npm run test:constructs

# カバレッジ付きテスト
npm run test:coverage
```

## 📁 プロジェクト構造

```
CloudFrontEc2AuroraWP_CDK/
├── bin/                          # CDKアプリケーションエントリーポイント
│   └── cloud_front_ec2_aurora_wp_cdk.ts
├── lib/                          # メインのCDKスタックとコンストラクト
│   ├── cloud_front_ec2_aurora_wp_cdk-stack.ts
│   ├── config/                   # 設定管理
│   │   └── environment.ts
│   ├── construct/                # CDKコンストラクト
│   │   ├── aurora-construct.ts   # Aurora MySQL Serverless
│   │   ├── ec2-construct.ts      # EC2 WordPress
│   │   ├── site_cloudfront.ts    # CloudFront CDN
│   │   ├── iam-construct.ts      # IAM権限
│   │   └── key-pair-construct.ts # EC2キーペア
│   └── utils/                    # ユーティリティ関数
│       └── common.ts
├── test/                         # テストファイル
│   ├── cloud_front_ec2_aurora_wp_cdk.test.ts
│   ├── integration.test.ts
│   ├── config/
│   ├── construct/
│   └── utils/
├── env.template                  # 環境設定テンプレート
├── AURORA_BACKUP_GUIDE.md        # Auroraバックアップガイド
└── README.md                     # このファイル
```

## 🔧 開発環境での使用

開発環境では、コスト削減のために一部のリソースをスキップできます：

```bash
# .envファイル
SKIP_CLOUDFRONT=true    # CloudFrontをスキップ
SKIP_AURORA=false       # Auroraは使用
DEBUG_MODE=true         # デバッグログ有効
```

## 💰 コスト最適化

### 開発環境

- Aurora 最小 ACU: 0.5
- 自動一時停止: 有効
- バックアップ: 無効（オプション）
- CloudFront: スキップ可能

### 本番環境

- Aurora 最小 ACU: 1.0 以上
- 自動一時停止: 無効
- バックアップ: 有効
- CloudFront: 有効

## 🛡️ セキュリティ

- **VPC 分離**: プライベートサブネットでの Aurora 配置
- **IAM 統合**: 最小権限の原則
- **セキュリティグループ**: 必要最小限のポート開放
- **Secrets Manager**: データベース認証情報の安全な管理
- **CloudFront**: DDoS 保護と WAF 統合

## 📊 監視とログ

- **CloudWatch**: EC2 と Aurora のメトリクス
- **CloudTrail**: API 呼び出しログ
- **Aurora Performance Insights**: データベースパフォーマンス監視

## 🔄 デプロイメント

### 初回デプロイ

```bash
cdk deploy
```

### 更新デプロイ

```bash
cdk deploy
```

### ロールバック

```bash
cdk rollback
```

### リソース削除

```bash
cdk destroy
```

## 🚨 トラブルシューティング

### よくある問題

1. **CDK ブートストラップエラー**

   ```bash
   cdk bootstrap aws://ACCOUNT-NUMBER/REGION
   ```

2. **権限エラー**

   - IAM ユーザーに必要な権限があることを確認
   - AWS CLI の設定を確認

3. **VPC 関連エラー**

   - 既存 VPC の存在確認
   - サブネット設定の確認

4. **Aurora 接続エラー**
   - 自動一時停止中の場合は数分待機
   - セキュリティグループ設定の確認

## 📚 参考資料

- [AWS CDK Documentation](https://docs.aws.amazon.com/cdk/)
- [Aurora MySQL Serverless v2](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-serverless-v2.html)
- [CloudFront Documentation](https://docs.aws.amazon.com/cloudfront/)
- [WordPress on AWS](https://aws.amazon.com/wordpress/)

## 🤝 コントリビューション

1. フォークを作成
2. フィーチャーブランチを作成 (`git checkout -b feature/amazing-feature`)
3. 変更をコミット (`git commit -m 'Add amazing feature'`)
4. ブランチにプッシュ (`git push origin feature/amazing-feature`)
5. プルリクエストを作成

## 📄 ライセンス

このプロジェクトは MIT ライセンスの下で公開されています。

## ⚠️ 注意事項

- 本番環境では必ずバックアップを有効にしてください
- セキュリティグループの設定を適切に行ってください
- 定期的なセキュリティアップデートを実施してください
- コスト監視を設定してください

## 📞 サポート

問題や質問がある場合は、GitHub の Issues ページで報告してください。
