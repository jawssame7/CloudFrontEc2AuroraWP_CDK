import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import { Construct } from 'constructs';
import { IAMConstruct } from './iam-construct';
import { KeyPairConstruct } from './key-pair-construct';
import { AuroraConstruct } from './aurora-construct';
import { config } from '../config/environment';

export interface EC2ConstructProps {
  // Aurora MySQL Serverless設定
  auroraCluster?: AuroraConstruct;

  // インスタンス設定
  instanceType?: ec2.InstanceType;
  createKeyPair?: boolean;
  keyPairName?: string;

  // ネットワーク設定
  vpc?: ec2.IVpc;
  allowedCidr?: string;

  // WordPress設定
  wordpressConfig?: {
    dbUser: string;
    dbPassword: string;
  };
}

export class EC2Construct extends Construct {
  public readonly instance: ec2.Instance;
  public readonly securityGroup: ec2.SecurityGroup;
  public readonly iamConstruct: IAMConstruct;
  public readonly keyPairConstruct?: KeyPairConstruct;

  constructor(scope: Construct, id: string, props?: EC2ConstructProps) {
    super(scope, id);

    // デフォルト値の設定
    const instanceType =
      props?.instanceType ||
      ec2.InstanceType.of(ec2.InstanceClass.T3, ec2.InstanceSize.MICRO);
    const createKeyPair = props?.createKeyPair !== false;
    const allowedCidr = props?.allowedCidr || '0.0.0.0/0';
    const wpDbUser = props?.wordpressConfig?.dbUser || 'wp_user';
    const wpDbPassword = props?.wordpressConfig?.dbPassword || 'WpPass123!';
    const defaultKeyPairName = config.ec2.keyPairName;

    // CIDRの検証
    if (allowedCidr !== '0.0.0.0/0') {
      const cidrRegex = /^(\d{1,3}\.){3}\d{1,3}\/\d{1,2}$/;
      if (!cidrRegex.test(allowedCidr)) {
        throw new Error(`Invalid IPv4 CIDR: "${allowedCidr}"`);
      }
    }

    // VPCの設定（指定されたVPCまたは新しいVPCを作成）
    let vpc: ec2.IVpc;
    if (props?.vpc) {
      vpc = props.vpc;
    } else {
      // 新しいVPCを作成
      vpc = new ec2.Vpc(this, 'WordPressVPC', {
        maxAzs: 2,
        natGateways: 1,
        subnetConfiguration: [
          {
            cidrMask: 24,
            name: 'Public',
            subnetType: ec2.SubnetType.PUBLIC,
          },
          {
            cidrMask: 24,
            name: 'Private',
            subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS,
          },
        ],
      });
    }

    // IAMコンストラクトの作成
    this.iamConstruct = new IAMConstruct(this, 'IAM');

    // KeyPairコンストラクトの作成（オプション）
    if (createKeyPair) {
      this.keyPairConstruct = new KeyPairConstruct(this, 'KeyPair', {
        keyPairName: props?.keyPairName,
        createKeyPair: true,
      });
    }

    // セキュリティグループの作成
    this.securityGroup = new ec2.SecurityGroup(this, 'WordPressSecurityGroup', {
      vpc,
      description: 'Security group for WordPress EC2 instance',
      allowAllOutbound: true,
    });

    // インバウンドルールの追加
    this.securityGroup.addIngressRule(
      ec2.Peer.ipv4(allowedCidr),
      ec2.Port.tcp(22),
      'Allow SSH access'
    );
    this.securityGroup.addIngressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.tcp(80),
      'Allow HTTP access'
    );
    this.securityGroup.addIngressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.tcp(443),
      'Allow HTTPS access'
    );

    // Aurora MySQL Serverlessを使用する場合は、セキュリティグループの相互接続を設定
    if (props?.auroraCluster) {
      props.auroraCluster.allowConnectionFrom(this.securityGroup);
    }

    // Amazon Linux 2023 AMI
    const ami = ec2.MachineImage.latestAmazonLinux2023();

    // EC2インスタンスの作成
    this.instance = new ec2.Instance(this, 'WordPressInstance', {
      vpc,
      vpcSubnets: {
        subnetType: ec2.SubnetType.PUBLIC,
      },
      instanceType,
      machineImage: ami,
      securityGroup: this.securityGroup,
      role: this.iamConstruct.role,
      keyName: this.keyPairConstruct?.keyPairName || defaultKeyPairName,
    });

    // Aurora情報を取得してUserDataで使用
    const databaseConfig = props?.auroraCluster
      ? {
          endpoint: props.auroraCluster.endpoint,
          secretArn: props.auroraCluster.secret.secretArn,
          port: props.auroraCluster.port,
        }
      : null;

    // UserDataスクリプトの作成
    const userDataContent = this.createUserDataScript(
      databaseConfig,
      wpDbUser,
      wpDbPassword
    );

    // UserDataを追加
    this.instance.addUserData(userDataContent);

    // Auroraのシークレットにアクセスする権限をEC2に付与
    if (props?.auroraCluster) {
      props.auroraCluster.secret.grantRead(this.iamConstruct.role);
    }

    // CloudFrontで使用するための出力
    new cdk.CfnOutput(this, 'EC2PublicIP', {
      value: this.instance.instancePublicIp,
      description: 'EC2 Instance Public IP',
    });

    new cdk.CfnOutput(this, 'EC2PublicDnsName', {
      value: this.instance.instancePublicDnsName,
      description: 'EC2 Instance Public DNS Name',
    });

    new cdk.CfnOutput(this, 'WordPressURL', {
      value: `http://${this.instance.instancePublicDnsName}`,
      description: 'WordPress Site URL',
    });

    new cdk.CfnOutput(this, 'EC2InstanceId', {
      value: this.instance.instanceId,
      description: 'EC2 Instance ID',
    });

    // SSMでのアクセス方法を出力
    new cdk.CfnOutput(this, 'SSMConnectCommand', {
      value: `aws ssm start-session --target ${this.instance.instanceId}`,
      description: 'Command to connect via SSM Session Manager',
    });
  }

  private createUserDataScript(
    databaseConfig: {
      endpoint: string;
      secretArn: string;
      port: number;
    } | null,
    wpDbUser: string,
    wpDbPassword: string
  ): string {
    const baseScript = this.createBaseScript();
    const databaseSetupScript = this.createDatabaseSetupScript(
      databaseConfig,
      wpDbUser,
      wpDbPassword
    );
    const wordpressSetupScript = this.createWordPressSetupScript();
    const wordpressConfigScript =
      this.createWordPressConfigScript(databaseConfig);
    const finalSetupScript = this.createFinalSetupScript();

    return (
      baseScript +
      databaseSetupScript +
      wordpressSetupScript +
      wordpressConfigScript +
      finalSetupScript
    );
  }

  private createBaseScript(): string {
    return `#!/bin/bash
exec > >(tee /var/log/user-data.log | logger -t user-data -s 2>/dev/console) 2>&1

echo "=== WordPress Installation Started ==="
date

# パッケージの更新
echo "Updating packages..."
dnf update -y

# 必要なパッケージのインストール
echo "Installing required packages..."
dnf install -y httpd php php-mysqlnd php-fpm php-json php-xml php-mbstring php-gd php-zip wget unzip mod_ssl certbot python3-certbot-apache jq awscli php-intl git php-curl php-opcache php-fileinfo php-exif ImageMagick php-pear php-devel mariadb105-server mariadb105 nc telnet bind-utils

# サービスの有効化と開始
echo "Starting services..."
systemctl enable httpd
systemctl start httpd

`;
  }

  private createDatabaseSetupScript(
    databaseConfig: {
      endpoint: string;
      secretArn: string;
      port: number;
    } | null,
    wpDbUser: string,
    wpDbPassword: string
  ): string {
    if (!databaseConfig) {
      return `
echo "No Aurora database configured - using local database setup if needed"
`;
    }

    return `
# Aurora MySQL Serverlessからデータベース接続情報を取得
echo "Getting Aurora database credentials..."

# 環境設定からリージョンを取得
REGION="${config.awsRegion}"
echo "Using configured region: \$REGION"
echo "Secret ARN: ${databaseConfig.secretArn}"

# AWS CLIが利用可能か確認
if ! command -v aws >/dev/null 2>&1; then
    echo "AWS CLI not found, installing..."
    dnf install -y awscli
fi

DB_SECRET=\$(aws secretsmanager get-secret-value --secret-id "${databaseConfig.secretArn}" --region "\$REGION" --query SecretString --output text)
if [ \$? -ne 0 ]; then
    echo "Failed to retrieve secret from AWS Secrets Manager"
    echo "Command: aws secretsmanager get-secret-value --secret-id ${databaseConfig.secretArn} --region \$REGION --query SecretString --output text"
    exit 1
fi
echo "Secret retrieved successfully"

DB_HOST="${databaseConfig.endpoint}"
DB_PORT="${databaseConfig.port}"
DB_USER=\$(echo \$DB_SECRET | jq -r .username)
DB_PASSWORD=\$(echo \$DB_SECRET | jq -r .password)

# 変数の初期化確認
echo "Variable initialization:"
echo "  DB_HOST: '\$DB_HOST'"
echo "  DB_HOST length: \${#DB_HOST}"
echo "  DB_HOST last char: '\${DB_HOST: -1}'"
echo "  DB_HOST last char hex: \$(echo -n "\${DB_HOST: -1}" | xxd -p)"
echo "  DB_PORT: '\$DB_PORT'"
echo "  DB_USER: '\$DB_USER'"
echo "  DB_PASSWORD: '***'"
echo "  Raw endpoint from config: '${databaseConfig.endpoint}'"

# 変数が空でないことを確認
if [ -z "\$DB_HOST" ]; then
    echo "Error: DB_HOST is empty"
    echo "Config endpoint: '${databaseConfig.endpoint}'"
    exit 1
fi

if [ -z "\$DB_PORT" ]; then
    echo "Error: DB_PORT is empty"
    echo "Config port: '${databaseConfig.port}'"
    exit 1
fi
DB_NAME="wordpress"
WP_USER="${wpDbUser}"
WP_PASSWORD="${wpDbPassword}"

# データベース接続情報の検証
if [ -z "\$DB_USER" ] || [ -z "\$DB_PASSWORD" ]; then
    echo "Failed to parse database credentials from secret"
    echo "Secret content: \$DB_SECRET"
    exit 1
fi

echo "Database connection info:"
echo "Host: \$DB_HOST"
echo "Port: \$DB_PORT"
echo "User: \$DB_USER"

# 変数の詳細確認
echo "Variable details:"
echo "  DB_HOST value: '\$DB_HOST'"
echo "  DB_HOST length: \${#DB_HOST}"
echo "  DB_HOST from config: '${databaseConfig.endpoint}'"

# Auroraデータベースに接続してWordPress用のデータベースとユーザーを作成
echo "Setting up WordPress database on Aurora..."

# MySQLクライアントの確認とインストール
echo "Checking MySQL client installation..."
if ! command -v mysql >/dev/null 2>&1; then
    echo "MySQL client not found, installing..."
    
    # 利用可能なMySQLクライアントパッケージを検索
    echo "Searching for available MySQL client packages..."
    dnf search mysql | grep -E "(mysql|mariadb)" | head -10
    
    # 複数のパッケージを試行
for package in mariadb105 mariadb105-server mysql80 mysql80-server mysql; do
    echo "Trying to install: \$package"
    dnf install -y \$package 2>/dev/null && {
        if command -v mysql >/dev/null 2>&1; then
            echo "Successfully installed MySQL client from package: \$package"
            break
        fi
    }
done

# 最終確認
if ! command -v mysql >/dev/null 2>&1; then
    echo "All MySQL client installation attempts failed"
    echo "Available packages:"
    dnf list available | grep -i mysql
    exit 1
fi
fi

echo "MySQL client found at: \$(which mysql)"

echo "Testing MySQL connection..."
echo "Connection command: mysql --host="\$DB_HOST" --port="\$DB_PORT" --user="\$DB_USER" --password="\$DB_PASSWORD""

# ホスト名の詳細デバッグ
echo "Hostname details:"
echo "  Hostname: \$DB_HOST"

echo "Creating WordPress database and user..."
mysql --host="\$DB_HOST" --port="\$DB_PORT" --user="\$DB_USER" --password="\$DB_PASSWORD" <<EOF
CREATE DATABASE IF NOT EXISTS \$DB_NAME;
CREATE USER IF NOT EXISTS '\$WP_USER'@'%' IDENTIFIED BY '\$WP_PASSWORD';
GRANT ALL PRIVILEGES ON \$DB_NAME.* TO '\$WP_USER'@'%';
FLUSH PRIVILEGES;
EOF

if [ \$? -eq 0 ]; then
    echo "Aurora database configuration completed successfully"
else
    echo "Aurora database configuration failed"
    echo "Last MySQL command exit code: \$?"
    exit 1
fi
`;
  }

  private createWordPressSetupScript(): string {
    return `
# WordPress のダウンロード & 設定
echo "Installing WordPress..."
cd /var/www/html
wget https://wordpress.org/latest.tar.gz
tar -xzf latest.tar.gz
mv wordpress/* .
rm -rf wordpress latest.tar.gz

# WordPressの設定
echo "Configuring WordPress..."
cp wp-config-sample.php wp-config.php
`;
  }

  private createWordPressConfigScript(
    databaseConfig: {
      endpoint: string;
      secretArn: string;
      port: number;
    } | null
  ): string {
    if (!databaseConfig) {
      return `
echo "WordPress configuration skipped - no database configured"
`;
    }

    return `
sed -i "s/database_name_here/\$DB_NAME/" wp-config.php
sed -i "s/username_here/\$WP_USER/" wp-config.php
sed -i "s/password_here/\$WP_PASSWORD/" wp-config.php
sed -i "s/localhost/\$DB_HOST/" wp-config.php
`;
  }

  private createFinalSetupScript(): string {
    return `
# WordPressセキュリティキーの設定
echo "Setting up WordPress security keys..."
SALT=\$(curl -L https://api.wordpress.org/secret-key/1.1/salt/)
STRING='put your unique phrase here'
printf '%s\\n' "g/\$STRING/d" a "\$SALT" . w | ed -s wp-config.php

# ファイル権限の設定
echo "Setting file permissions..."
chown -R apache:apache /var/www/html
chmod -R 755 /var/www/html
find /var/www/html -type f -exec chmod 644 {} \\;

# Apache設定の調整
echo "Configuring Apache..."
sed -i 's/AllowOverride None/AllowOverride All/' /etc/httpd/conf/httpd.conf

# PHP設定の調整
echo "Configuring PHP..."
sed -i 's/upload_max_filesize = 2M/upload_max_filesize = 64M/' /etc/php.ini
sed -i 's/post_max_size = 8M/post_max_size = 64M/' /etc/php.ini
sed -i 's/max_execution_time = 30/max_execution_time = 300/' /etc/php.ini
sed -i 's/memory_limit = 128M/memory_limit = 256M/' /etc/php.ini

# Apache 再起動
echo "Restarting Apache..."
systemctl restart httpd

echo "=== WordPress Installation Completed ==="
echo "You can now access WordPress at: http://\$(curl -s http://169.254.169.254/latest/meta-data/public-ipv4)/"
date
`;
  }
}
