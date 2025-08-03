# Aurora MySQL Serverless v2 バックアップ設定ガイド

## 📊 バックアップ設定オプション

Aurora MySQL Serverless v2 コンストラクトでは、バックアップ機能を柔軟に制御できます。

## ⚙️ 設定方法

### 1. **バックアップ有効（デフォルト）**

```typescript
const auroraCluster = new AuroraConstruct(this, 'WordPressAurora', {
  vpc,
  enableBackup: true, // バックアップ有効
  backupRetention: cdk.Duration.days(7), // 7日間保持
  deletionProtection: true, // 削除保護有効
});
```

### 2. **バックアップ無効（コスト削減）**

```typescript
const auroraCluster = new AuroraConstruct(this, 'WordPressAurora', {
  vpc,
  enableBackup: false, // バックアップ無効
  // backupRetentionは無視される
  deletionProtection: false, // 開発環境用
});
```

### 3. **カスタムバックアップ設定**

```typescript
const auroraCluster = new AuroraConstruct(this, 'WordPressAurora', {
  vpc,
  enableBackup: true,
  backupRetention: cdk.Duration.days(30), // 30日間保持
  deletionProtection: true,
});
```

## 📋 設定パラメータ

| パラメータ           | タイプ   | デフォルト | 説明                                                 |
| -------------------- | -------- | ---------- | ---------------------------------------------------- |
| `enableBackup`       | boolean  | `true`     | バックアップ機能の有効/無効                          |
| `backupRetention`    | Duration | `7日`      | バックアップ保持期間（enableBackup=true の場合のみ） |
| `deletionProtection` | boolean  | `true`     | クラスター削除保護                                   |

## 🚀 Aurora Serverless v2 の特徴

### **自動スケーリング**
- **最小ACU**: 0.5（デフォルト）
- **最大ACU**: 2.0（デフォルト）
- **自動一時停止**: 5分間アイドル後（デフォルト）

### **コスト最適化**
- 使用時のみ課金
- アイドル時の自動一時停止
- 負荷に応じた自動スケーリング

## 🕐 バックアップ時間

バックアップが有効な場合：

- **バックアップウィンドウ**: `03:00-04:00 UTC`（日本時間 12:00-13:00）
- **メンテナンスウィンドウ**: `日曜日 04:00-05:00 UTC`（日本時間 日曜日 13:00-14:00）

## 💰 コスト影響

### バックアップ有効時

- ✅ データ保護
- ✅ ポイントインタイムリカバリ
- ❌ バックアップストレージ料金発生

### バックアップ無効時

- ❌ データ保護なし
- ❌ ポイントインタイムリカバリ不可
- ✅ バックアップストレージ料金なし

## 🔧 環境別推奨設定

### 開発環境

```bash
# .envファイル
ENABLE_BACKUP=false
DELETION_PROTECTION=false
MIN_CAPACITY=0.5
MAX_CAPACITY=1.0
AUTO_PAUSE=true
```

### ステージング環境

```bash
# .envファイル
ENABLE_BACKUP=true
BACKUP_RETENTION_DAYS=3
DELETION_PROTECTION=false
MIN_CAPACITY=0.5
MAX_CAPACITY=2.0
AUTO_PAUSE=true
```

### 本番環境

```bash
# .envファイル
ENABLE_BACKUP=true
BACKUP_RETENTION_DAYS=30
DELETION_PROTECTION=true
MIN_CAPACITY=1.0
MAX_CAPACITY=4.0
AUTO_PAUSE=false
```

## 🌐 VPC設定

### **既存VPC使用（デフォルト）**
```bash
# .envファイル
CREATE_NEW_VPC=false
VPC_ID=  # 空の場合はデフォルトVPCを使用
```

### **特定のVPC使用**
```bash
# .envファイル
CREATE_NEW_VPC=false
VPC_ID=vpc-12345678
```

### **新規VPC作成**
```bash
# .envファイル
CREATE_NEW_VPC=true
VPC_MAX_AZS=2
VPC_NAT_GATEWAYS=1
```

## 🔑 キーペア設定

### **キーペア作成**
```bash
# .envファイル
CREATE_KEY_PAIR=true
KEY_PAIR_NAME=wordpress-keypair
```

### **既存キーペア使用**
```bash
# .envファイル
CREATE_KEY_PAIR=false
KEY_PAIR_NAME=existing-keypair
```

## 📊 出力情報

デプロイ後、以下の情報が出力されます：

```json
{
  "BackupSettings": {
    "enabled": true,
    "retention": "7 days",
    "window": "03:00-04:00 UTC"
  },
  "ConnectionInfo": {
    "endpoint": "cluster-endpoint.cluster-region.rds.amazonaws.com",
    "port": 3306,
    "databaseName": "wordpress",
    "secretArn": "arn:aws:secretsmanager:..."
  }
}
```

## ⚠️ 注意事項

1. **バックアップ無効時**: データ保護されないため、重要なデータには推奨されません
2. **保持期間**: 1〜35 日の範囲で設定可能
3. **削除保護**: 本番環境では必ず有効にしてください
4. **復旧**: バックアップからの復旧は AWS コンソールまたは CLI で実行
5. **VPC設定**: 既存VPCを使用する場合は、適切なサブネットとセキュリティグループが設定されていることを確認
6. **キーペア**: 既存キーペアを使用する場合は、事前にAWSで作成されていることを確認

## 🔄 設定変更

既存のクラスターでバックアップ設定を変更する場合：

```bash
# 設定変更後に再デプロイ
cdk deploy
```

バックアップ設定の変更は、クラスターの再起動なしで適用されます。

## 🛠 トラブルシューティング

### Aurora接続エラー
```bash
# Auroraが自動一時停止中の場合
# 数分待ってから再試行してください
```

### VPC関連エラー
```bash
# 既存VPCの確認
aws ec2 describe-vpcs --vpc-ids vpc-12345678

# デフォルトVPCの確認
aws ec2 describe-vpcs --filters "Name=is-default,Values=true"
```

### キーペア関連エラー
```bash
# 既存キーペアの確認
aws ec2 describe-key-pairs --key-names your-key-name
```
