import {
  config,
  validateConfig,
  getCdkInstanceType,
  getCdkPriceClass,
} from '../../lib/config/environment';

// Mock environment variables
const originalEnv = process.env;

describe('Configuration', () => {
  beforeEach(() => {
    jest.resetModules();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  describe('Environment Configuration', () => {
    test('should load default configuration', () => {
      // 環境変数をクリアしてデフォルト値をテスト
      const originalEnv = { ...process.env };

      // すべての環境変数をクリア
      Object.keys(process.env).forEach((key) => {
        delete process.env[key];
      });

      // モジュールを再読み込み
      jest.resetModules();
      const { config: freshConfig } = require('../../lib/config/environment');

      expect(freshConfig.environment).toBe('development');
      expect(freshConfig.awsRegion).toBe('ap-northeast-1');
      expect(freshConfig.aurora.databaseName).toBe('wordpress');
      expect(freshConfig.ec2.instanceType).toBe('t3.micro');

      // 環境変数を復元
      process.env = originalEnv;
    });

    test('should load custom environment variables', () => {
      process.env.ENVIRONMENT = 'production';
      process.env.AWS_REGION = 'us-west-2';
      process.env.DATABASE_NAME = 'customdb';
      process.env.INSTANCE_TYPE = 't3.small';

      // Re-import to get fresh config
      const { config: freshConfig } = require('../../lib/config/environment');

      expect(freshConfig.environment).toBe('production');
      expect(freshConfig.awsRegion).toBe('us-west-2');
      expect(freshConfig.aurora.databaseName).toBe('customdb');
      expect(freshConfig.ec2.instanceType).toBe('t3.small');
    });

    test('should validate environment values', () => {
      process.env.ENVIRONMENT = 'invalid';

      expect(() => {
        const { parseEnvironment } = require('../../lib/config/environment');
        parseEnvironment('invalid');
      }).toThrow('Invalid environment: invalid');
    });

    test('should validate instance type format', () => {
      process.env.INSTANCE_TYPE = 'invalid-type';

      expect(() => {
        const { parseInstanceType } = require('../../lib/config/environment');
        parseInstanceType('invalid-type');
      }).toThrow('Invalid instance type format: invalid-type');
    });

    test('should validate price class', () => {
      process.env.PRICE_CLASS = 'INVALID_CLASS';

      expect(() => {
        const { parsePriceClass } = require('../../lib/config/environment');
        parsePriceClass('INVALID_CLASS');
      }).toThrow('Invalid price class: INVALID_CLASS');
    });
  });

  describe('Aurora Configuration', () => {
    test('should load Aurora defaults', () => {
      expect(config.aurora.minCapacity).toBe(0.5);
      expect(config.aurora.maxCapacity).toBe(2.0);
      expect(config.aurora.autoPause).toBe(true);
      expect(config.aurora.enableBackup).toBe(true);
      expect(config.aurora.backupRetentionDays).toBe(7);
      expect(config.aurora.deletionProtection).toBe(false);
    });

    test('should load custom Aurora settings', () => {
      process.env.MIN_CAPACITY = '1.0';
      process.env.MAX_CAPACITY = '4.0';
      process.env.AUTO_PAUSE = 'false';
      process.env.ENABLE_BACKUP = 'false';
      process.env.BACKUP_RETENTION_DAYS = '14';
      process.env.DELETION_PROTECTION = 'true';

      const { config: freshConfig } = require('../../lib/config/environment');

      expect(freshConfig.aurora.minCapacity).toBe(1.0);
      expect(freshConfig.aurora.maxCapacity).toBe(4.0);
      expect(freshConfig.aurora.autoPause).toBe(false);
      expect(freshConfig.aurora.enableBackup).toBe(false);
      expect(freshConfig.aurora.backupRetentionDays).toBe(14);
      expect(freshConfig.aurora.deletionProtection).toBe(true);
    });

    test('should parse boolean values correctly', () => {
      // 環境変数をクリアしてデフォルト値をテスト
      const originalEnv = { ...process.env };

      // すべての環境変数をクリア
      Object.keys(process.env).forEach((key) => {
        delete process.env[key];
      });

      // モジュールを再読み込み
      jest.resetModules();
      const { config: freshConfig } = require('../../lib/config/environment');

      // デフォルト値のテスト
      expect(freshConfig.aurora.autoPause).toBe(true);
      expect(freshConfig.aurora.enableBackup).toBe(true);
      expect(freshConfig.aurora.deletionProtection).toBe(false);
      expect(freshConfig.ec2.createKeyPair).toBe(true);
      expect(freshConfig.development.debugMode).toBe(false);

      // 環境変数を復元
      process.env = originalEnv;
    });

    test('should parse number values correctly', () => {
      // 環境変数をクリアしてデフォルト値をテスト
      const originalEnv = { ...process.env };

      // すべての環境変数をクリア
      Object.keys(process.env).forEach((key) => {
        delete process.env[key];
      });

      // モジュールを再読み込み
      jest.resetModules();
      const { config: freshConfig } = require('../../lib/config/environment');

      // デフォルト値のテスト
      expect(freshConfig.aurora.minCapacity).toBe(0.5);
      expect(freshConfig.aurora.maxCapacity).toBe(2.0);
      expect(freshConfig.aurora.backupRetentionDays).toBe(7);

      // 環境変数を復元
      process.env = originalEnv;
    });
  });

  describe('EC2 Configuration', () => {
    test('should load EC2 defaults', () => {
      expect(config.ec2.instanceType).toBe('t3.micro');
      expect(config.ec2.createKeyPair).toBe(true);
      expect(config.ec2.keyPairName).toBe('wordpress-keypair');
      expect(config.ec2.allowedCidr).toBe('0.0.0.0/0');
    });

    test('should load custom EC2 settings', () => {
      process.env.INSTANCE_TYPE = 't3.medium';
      process.env.CREATE_KEY_PAIR = 'false';
      process.env.KEY_PAIR_NAME = 'custom-key';
      process.env.ALLOWED_CIDR = '192.168.1.0/24';

      const { config: freshConfig } = require('../../lib/config/environment');

      expect(freshConfig.ec2.instanceType).toBe('t3.medium');
      expect(freshConfig.ec2.createKeyPair).toBe(false);
      expect(freshConfig.ec2.keyPairName).toBe('custom-key');
      expect(freshConfig.ec2.allowedCidr).toBe('192.168.1.0/24');
    });
  });

  describe('CloudFront Configuration', () => {
    test('should load CloudFront defaults', () => {
      expect(config.cloudfront.priceClass).toBe('PRICE_CLASS_100');
      expect(config.cloudfront.customDomainName).toBeUndefined();
      expect(config.cloudfront.certificateArn).toBeUndefined();
    });

    test('should load custom CloudFront settings', () => {
      process.env.PRICE_CLASS = 'PRICE_CLASS_200';
      process.env.CUSTOM_DOMAIN_NAME = 'example.com';
      process.env.CERTIFICATE_ARN =
        'arn:aws:acm:us-east-1:123456789012:certificate/test';

      const { config: freshConfig } = require('../../lib/config/environment');

      expect(freshConfig.cloudfront.priceClass).toBe('PRICE_CLASS_200');
      expect(freshConfig.cloudfront.customDomainName).toBe('example.com');
      expect(freshConfig.cloudfront.certificateArn).toBe(
        'arn:aws:acm:us-east-1:123456789012:certificate/test'
      );
    });
  });

  describe('WordPress Configuration', () => {
    test('should load WordPress defaults', () => {
      expect(config.wordpress.dbUser).toBe('wp_user');
      expect(config.wordpress.dbPassword).toBe('WpPass123!');
    });

    test('should load custom WordPress settings', () => {
      process.env.WP_DB_USER = 'custom_user';
      process.env.WP_DB_PASSWORD = 'custom_password';

      const { config: freshConfig } = require('../../lib/config/environment');

      expect(freshConfig.wordpress.dbUser).toBe('custom_user');
      expect(freshConfig.wordpress.dbPassword).toBe('custom_password');
    });
  });

  describe('Development Configuration', () => {
    test('should load development defaults', () => {
      expect(config.development.debugMode).toBe(false);
      expect(config.development.skipCloudFront).toBe(false);
      expect(config.development.skipAurora).toBe(false);
    });

    test('should load custom development settings', () => {
      process.env.DEBUG_MODE = 'true';
      process.env.SKIP_CLOUDFRONT = 'true';
      process.env.SKIP_AURORA = 'true';

      const { config: freshConfig } = require('../../lib/config/environment');

      expect(freshConfig.development.debugMode).toBe(true);
      expect(freshConfig.development.skipCloudFront).toBe(true);
      expect(freshConfig.development.skipAurora).toBe(true);
    });
  });

  describe('CDK Helper Functions', () => {
    test('should convert instance type string to CDK instance type', () => {
      const instanceType = getCdkInstanceType('t3.micro');
      expect(instanceType).toBeDefined();
      expect(instanceType.toString()).toBe('t3.micro');
    });

    test('should throw error for unsupported instance type', () => {
      expect(() => getCdkInstanceType('invalid.type')).toThrow(
        'Unsupported instance type: invalid.type'
      );
    });

    test('should convert price class string to CDK price class', () => {
      const priceClass = getCdkPriceClass('PRICE_CLASS_100');
      expect(priceClass).toBeDefined();
    });

    test('should throw error for invalid price class', () => {
      expect(() => getCdkPriceClass('INVALID')).toThrow(
        'Invalid price class: INVALID'
      );
    });
  });

  describe('Configuration Validation', () => {
    test('should validate configuration successfully', () => {
      expect(() => validateConfig()).not.toThrow();
    });

    test('should throw error for missing certificate with custom domain', () => {
      process.env.CUSTOM_DOMAIN_NAME = 'example.com';
      // Don't set CERTIFICATE_ARN

      expect(() => {
        const { validateConfig } = require('../../lib/config/environment');
        validateConfig();
      }).toThrow('CERTIFICATE_ARN is required when CUSTOM_DOMAIN_NAME is set');
    });

    test('should throw error for invalid backup retention', () => {
      process.env.ENABLE_BACKUP = 'true';
      process.env.BACKUP_RETENTION_DAYS = '40'; // > 35 days

      expect(() => {
        const { validateConfig } = require('../../lib/config/environment');
        validateConfig();
      }).toThrow('Backup retention days must be between 1 and 35');
    });

    test('should validate backup retention when backup is disabled', () => {
      process.env.ENABLE_BACKUP = 'false';
      process.env.BACKUP_RETENTION_DAYS = '40'; // Invalid but should not throw

      expect(() => {
        const { validateConfig } = require('../../lib/config/environment');
        validateConfig();
      }).not.toThrow();
    });
  });

  describe('Environment Variable Validation', () => {
    test('should validate required environment variables', () => {
      // 環境変数の検証は設定オブジェクトのテストで間接的にテストされる
      expect(config.aurora.databaseName).toBeDefined();
      expect(config.ec2.instanceType).toBeDefined();
      expect(config.wordpress.dbUser).toBeDefined();
    });
  });
});
