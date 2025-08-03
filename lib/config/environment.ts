import * as dotenv from 'dotenv';
import * as cdk from 'aws-cdk-lib';

// .envファイルを読み込み
dotenv.config();

// 型定義
export interface EnvironmentConfig {
  // General
  environment: 'development' | 'staging' | 'production';
  awsRegion: string;

  // VPC
  vpc: {
    createNewVpc: boolean;
    vpcId?: string;
    maxAzs?: number;
    natGateways?: number;
  };

  // Aurora
  aurora: {
    databaseName: string;
    masterUsername: string;
    minCapacity: number;
    maxCapacity: number;
    autoPause: boolean;
    enableBackup: boolean;
    backupRetentionDays: number;
    deletionProtection: boolean;
    // 新しく追加
    enablePerformanceInsights?: boolean;
    performanceInsightRetention?: number;
    enableCloudWatchLogs?: boolean;
    maintenanceWindow?: string;
  };

  // EC2
  ec2: {
    instanceType: string;
    createKeyPair: boolean;
    keyPairName: string;
    allowedCidr: string;
    // 新しく追加
    enableDetailedMonitoring?: boolean;
    userDataScript?: string;
    tags?: Record<string, string>;
  };

  // CloudFront
  cloudfront: {
    customDomainName?: string;
    certificateArn?: string;
    priceClass: 'PRICE_CLASS_ALL' | 'PRICE_CLASS_200' | 'PRICE_CLASS_100';
    // 新しく追加
    enableWAF?: boolean;
    enableCompression?: boolean;
    defaultRootObject?: string;
  };

  // WordPress
  wordpress: {
    dbUser: string;
    dbPassword: string;
    // 新しく追加
    version?: string;
    plugins?: string[];
    themes?: string[];
  };

  // Development
  development: {
    debugMode: boolean;
    skipCloudFront: boolean;
    skipAurora: boolean;
    // 新しく追加
    enableCostOptimization?: boolean;
    enableMonitoring?: boolean;
  };
}

// 環境変数のバリデーション関数
export function validateEnvVar(
  name: string,
  value: string | undefined,
  required: boolean = true
): string {
  if (required && (!value || value.trim() === '')) {
    throw new Error(`Environment variable ${name} is required but not set`);
  }
  return value || '';
}

export function parseBoolean(
  value: string | undefined,
  defaultValue: boolean = false
): boolean {
  if (!value) return defaultValue;
  return value.toLowerCase() === 'true' || value === '1';
}

export function parseNumber(
  value: string | undefined,
  defaultValue: number = 0
): number {
  if (!value) return defaultValue;
  const parsed = parseFloat(value);
  if (isNaN(parsed)) {
    throw new Error(`Invalid number value: ${value}`);
  }
  return parsed;
}

function parseInstanceType(value: string | undefined): string {
  const instanceType = value || 't3.micro';
  // 基本的な検証
  if (!instanceType.match(/^[a-z0-9]+\.[a-z0-9]+$/)) {
    throw new Error(`Invalid instance type format: ${instanceType}`);
  }
  return instanceType;
}

function parsePriceClass(
  value: string | undefined
): 'PRICE_CLASS_ALL' | 'PRICE_CLASS_200' | 'PRICE_CLASS_100' {
  const priceClass = value || 'PRICE_CLASS_100';
  if (
    !['PRICE_CLASS_ALL', 'PRICE_CLASS_200', 'PRICE_CLASS_100'].includes(
      priceClass
    )
  ) {
    throw new Error(`Invalid price class: ${priceClass}`);
  }
  return priceClass as
    | 'PRICE_CLASS_ALL'
    | 'PRICE_CLASS_200'
    | 'PRICE_CLASS_100';
}

function parseEnvironment(
  value: string | undefined
): 'development' | 'staging' | 'production' {
  const env = value || 'development';
  if (!['development', 'staging', 'production'].includes(env)) {
    throw new Error(
      `Invalid environment: ${env}. Must be one of: development, staging, production`
    );
  }
  return env as 'development' | 'staging' | 'production';
}

// 設定オブジェクトの作成
export const config: EnvironmentConfig = {
  // General
  environment: parseEnvironment(process.env.ENVIRONMENT),
  awsRegion:
    validateEnvVar('AWS_REGION', process.env.AWS_REGION, false) || 'us-east-1',

  // VPC
  vpc: {
    createNewVpc: parseBoolean(process.env.CREATE_NEW_VPC, false),
    vpcId: process.env.VPC_ID || undefined,
    maxAzs: parseNumber(process.env.VPC_MAX_AZS, 2),
    natGateways: parseNumber(process.env.VPC_NAT_GATEWAYS, 1),
  },

  // Aurora
  aurora: {
    databaseName:
      validateEnvVar('DATABASE_NAME', process.env.DATABASE_NAME, false) ||
      'wordpress',
    masterUsername:
      validateEnvVar('MASTER_USERNAME', process.env.MASTER_USERNAME, false) ||
      'admin',
    minCapacity: parseNumber(process.env.MIN_CAPACITY, 0.5),
    maxCapacity: parseNumber(process.env.MAX_CAPACITY, 2.0),
    autoPause: parseBoolean(process.env.AUTO_PAUSE, true),
    enableBackup: parseBoolean(process.env.ENABLE_BACKUP, true),
    backupRetentionDays: parseNumber(process.env.BACKUP_RETENTION_DAYS, 7),
    deletionProtection: parseBoolean(process.env.DELETION_PROTECTION, false),
  },

  // EC2
  ec2: {
    instanceType: parseInstanceType(process.env.INSTANCE_TYPE),
    createKeyPair: parseBoolean(process.env.CREATE_KEY_PAIR, true),
    keyPairName:
      validateEnvVar('KEY_PAIR_NAME', process.env.KEY_PAIR_NAME, false) ||
      'wordpress-keypair',
    allowedCidr:
      validateEnvVar('ALLOWED_CIDR', process.env.ALLOWED_CIDR, false) ||
      '0.0.0.0/0',
  },

  // CloudFront
  cloudfront: {
    customDomainName: process.env.CUSTOM_DOMAIN_NAME || undefined,
    certificateArn: process.env.CERTIFICATE_ARN || undefined,
    priceClass: parsePriceClass(process.env.PRICE_CLASS),
  },

  // WordPress
  wordpress: {
    dbUser:
      validateEnvVar('WP_DB_USER', process.env.WP_DB_USER, false) || 'wp_user',
    dbPassword:
      validateEnvVar('WP_DB_PASSWORD', process.env.WP_DB_PASSWORD, false) ||
      'WpPass123!',
  },

  // Development
  development: {
    debugMode: parseBoolean(process.env.DEBUG_MODE, false),
    skipCloudFront: parseBoolean(process.env.SKIP_CLOUDFRONT, false),
    skipAurora: parseBoolean(process.env.SKIP_AURORA, false),
  },
};

// CDK用のヘルパー関数
export const getCdkInstanceType = (
  instanceTypeString: string
): cdk.aws_ec2.InstanceType => {
  const [instanceClass, instanceSize] = instanceTypeString.split('.');

  // インスタンスクラスのマッピング
  const classMap: { [key: string]: cdk.aws_ec2.InstanceClass } = {
    t3: cdk.aws_ec2.InstanceClass.T3,
    t2: cdk.aws_ec2.InstanceClass.T2,
    m5: cdk.aws_ec2.InstanceClass.M5,
    m4: cdk.aws_ec2.InstanceClass.M4,
    c5: cdk.aws_ec2.InstanceClass.C5,
    c4: cdk.aws_ec2.InstanceClass.C4,
    r5: cdk.aws_ec2.InstanceClass.R5,
    r4: cdk.aws_ec2.InstanceClass.R4,
  };

  // インスタンスサイズのマッピング
  const sizeMap: { [key: string]: cdk.aws_ec2.InstanceSize } = {
    nano: cdk.aws_ec2.InstanceSize.NANO,
    micro: cdk.aws_ec2.InstanceSize.MICRO,
    small: cdk.aws_ec2.InstanceSize.SMALL,
    medium: cdk.aws_ec2.InstanceSize.MEDIUM,
    large: cdk.aws_ec2.InstanceSize.LARGE,
    xlarge: cdk.aws_ec2.InstanceSize.XLARGE,
    '2xlarge': cdk.aws_ec2.InstanceSize.XLARGE2,
    '4xlarge': cdk.aws_ec2.InstanceSize.XLARGE4,
  };

  const cdkInstanceClass = classMap[instanceClass];
  const cdkInstanceSize = sizeMap[instanceSize];

  if (!cdkInstanceClass || !cdkInstanceSize) {
    throw new Error(`Unsupported instance type: ${instanceTypeString}`);
  }

  return cdk.aws_ec2.InstanceType.of(cdkInstanceClass, cdkInstanceSize);
};

export const getCdkPriceClass = (
  priceClass: string
): cdk.aws_cloudfront.PriceClass => {
  switch (priceClass) {
    case 'PRICE_CLASS_ALL':
      return cdk.aws_cloudfront.PriceClass.PRICE_CLASS_ALL;
    case 'PRICE_CLASS_200':
      return cdk.aws_cloudfront.PriceClass.PRICE_CLASS_200;
    case 'PRICE_CLASS_100':
      return cdk.aws_cloudfront.PriceClass.PRICE_CLASS_100;
    default:
      throw new Error(`Invalid price class: ${priceClass}`);
  }
};

// 設定の検証
export const validateConfig = (): void => {
  console.log('🔧 Configuration loaded:');
  console.log(`   Environment: ${config.environment}`);
  console.log(`   AWS Region: ${config.awsRegion}`);
  console.log(`   Database: ${config.aurora.databaseName}`);
  console.log(`   Instance Type: ${config.ec2.instanceType}`);
  console.log(`   Backup Enabled: ${config.aurora.enableBackup}`);
  console.log(`   Price Class: ${config.cloudfront.priceClass}`);

  // カスタムドメインの検証
  if (config.cloudfront.customDomainName && !config.cloudfront.certificateArn) {
    throw new Error(
      'CERTIFICATE_ARN is required when CUSTOM_DOMAIN_NAME is set'
    );
  }

  // バックアップ保持期間の検証
  if (
    config.aurora.enableBackup &&
    (config.aurora.backupRetentionDays < 1 ||
      config.aurora.backupRetentionDays > 35)
  ) {
    throw new Error('Backup retention days must be between 1 and 35');
  }

  console.log('✅ Configuration validation passed');
};
