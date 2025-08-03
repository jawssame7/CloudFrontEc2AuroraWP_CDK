import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { SiteCloudFront } from './construct/site_cloudfront';
import { EC2Construct } from './construct/ec2-construct';
import { AuroraConstruct } from './construct/aurora-construct';
import {
  config,
  validateConfig,
  getCdkInstanceType,
  getCdkPriceClass,
} from './config/environment';

export class CloudFrontEc2AuroraWpCdkStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // 設定の検証
    validateConfig();

    // VPCの作成（設定に応じて既存VPCを使用または新規作成）
    let vpc: cdk.aws_ec2.IVpc;

    if (config.vpc.createNewVpc) {
      // 新しいVPCを作成
      vpc = new cdk.aws_ec2.Vpc(this, 'WordPressVPC', {
        maxAzs: config.vpc.maxAzs,
        natGateways: config.vpc.natGateways,
        subnetConfiguration: [
          {
            cidrMask: 24,
            name: 'Public',
            subnetType: cdk.aws_ec2.SubnetType.PUBLIC,
          },
          {
            cidrMask: 24,
            name: 'Private',
            subnetType: cdk.aws_ec2.SubnetType.PRIVATE_WITH_EGRESS,
          },
        ],
      });
    } else {
      // 既存のVPCを使用（デフォルトVPCまたは指定されたVPC）
      if (config.vpc.vpcId) {
        // 指定されたVPC IDを使用
        vpc = cdk.aws_ec2.Vpc.fromLookup(this, 'ExistingVPC', {
          vpcId: config.vpc.vpcId,
        });
      } else {
        // デフォルトVPCを使用
        vpc = cdk.aws_ec2.Vpc.fromLookup(this, 'DefaultVPC', {
          isDefault: true,
        });
      }
    }

    // Aurora MySQL Serverless クラスターの作成（設定によってスキップ可能）
    let auroraCluster: AuroraConstruct | undefined;

    if (!config.development.skipAurora) {
      auroraCluster = new AuroraConstruct(this, 'WordPressAurora', {
        vpc,
        databaseName: config.aurora.databaseName,
        masterUsername: config.aurora.masterUsername,
        minCapacity: config.aurora.minCapacity,
        maxCapacity: config.aurora.maxCapacity,
        autoPause: config.aurora.autoPause,
        enableBackup: config.aurora.enableBackup,
        backupRetention: cdk.Duration.days(config.aurora.backupRetentionDays),
        deletionProtection: config.aurora.deletionProtection,
      });
    }

    // WordPress EC2インスタンスの作成
    const wordpressEC2 = new EC2Construct(this, 'WordPressEC2', {
      // Aurora MySQL Serverless設定
      auroraCluster,

      // インスタンス設定
      instanceType: getCdkInstanceType(config.ec2.instanceType),
      createKeyPair: config.ec2.createKeyPair,
      keyPairName: config.ec2.keyPairName,

      // ネットワーク設定
      vpc,
      allowedCidr: config.ec2.allowedCidr,

      // WordPress設定
      wordpressConfig: {
        dbUser: config.wordpress.dbUser,
        dbPassword: config.wordpress.dbPassword,
      },
    });

    // WordPress CloudFront CDN構築（設定によってスキップ可能）
    let wordpressCloudFront: SiteCloudFront | undefined;

    if (!config.development.skipCloudFront) {
      wordpressCloudFront = new SiteCloudFront(this, 'WordPressCloudFront', {
        originDomainName: wordpressEC2.instance.instancePublicDnsName,
        domainName: config.cloudfront.customDomainName,
        certificateArn: config.cloudfront.certificateArn,
        priceClass: getCdkPriceClass(config.cloudfront.priceClass),
      });
    }

    // === 出力情報 ===

    // 環境設定情報
    new cdk.CfnOutput(this, 'EnvironmentInfo', {
      value: JSON.stringify({
        environment: config.environment,
        region: config.awsRegion,
        vpcConfig: {
          createNewVpc: config.vpc.createNewVpc,
          vpcId: config.vpc.vpcId || 'default',
          maxAzs: config.vpc.maxAzs,
          natGateways: config.vpc.natGateways,
        },
        auroraEnabled: !config.development.skipAurora,
        cloudFrontEnabled: !config.development.skipCloudFront,
        debugMode: config.development.debugMode,
      }),
      description: 'Environment Configuration (JSON)',
    });

    // EC2の直接アクセスURL
    new cdk.CfnOutput(this, 'DirectEC2URL', {
      value: `http://${wordpressEC2.instance.instancePublicDnsName}`,
      description: 'WordPress サイトの直接EC2 URL',
    });

    // CloudFront URL（CloudFrontが有効な場合のみ）
    if (wordpressCloudFront) {
      new cdk.CfnOutput(this, 'CloudFrontURL', {
        value: `https://${wordpressCloudFront.distribution.distributionDomainName}`,
        description: 'WordPress サイトのCloudFront URL',
      });

      // カスタムドメインURL（設定されている場合）
      if (config.cloudfront.customDomainName) {
        new cdk.CfnOutput(this, 'CustomDomainURL', {
          value: `https://${config.cloudfront.customDomainName}`,
          description: 'WordPress サイトのカスタムドメインURL',
        });
      }
    }

    // Aurora接続情報（Auroraが有効な場合のみ）
    if (auroraCluster) {
      new cdk.CfnOutput(this, 'AuroraEndpoint', {
        value: auroraCluster.endpoint,
        description: 'Aurora MySQL Serverless Endpoint',
      });

      new cdk.CfnOutput(this, 'AuroraSecretArn', {
        value: auroraCluster.secret.secretArn,
        description: 'Aurora MySQL Serverless Secret ARN',
      });
    }

    // デプロイ完了後の手順
    const deploymentSteps: any = {
      step1: 'EC2インスタンスの起動完了を待つ（約5-10分）',
      step2: `http://${wordpressEC2.instance.instancePublicDnsName} でWordPressセットアップを完了`,
    };

    if (wordpressCloudFront) {
      deploymentSteps.step3 = `https://${wordpressCloudFront.distribution.distributionDomainName} でCDN経由アクセスを確認`;
      if (config.cloudfront.customDomainName) {
        deploymentSteps.step4 = `https://${config.cloudfront.customDomainName} でカスタムドメインアクセスを確認`;
      }
    }

    if (auroraCluster) {
      deploymentSteps.stepAurora = 'Aurora接続確認（必要に応じて）';
    }

    new cdk.CfnOutput(this, 'PostDeploymentSteps', {
      value: JSON.stringify(deploymentSteps),
      description: 'Post-deployment steps (JSON format)',
    });

    // 重要な情報をまとめて出力
    const summary: any = {
      ec2InstanceId: wordpressEC2.instance.instanceId,
      keyPairName: wordpressEC2.keyPairConstruct?.keyPairName || 'none',
      environment: config.environment,
      instanceType: config.ec2.instanceType,
    };

    if (auroraCluster) {
      summary.auroraClusterId = auroraCluster.cluster.clusterIdentifier;
      summary.secretArn = auroraCluster.secret.secretArn;
      summary.backupEnabled = config.aurora.enableBackup;
    }

    if (wordpressCloudFront) {
      summary.cloudFrontDistributionId =
        wordpressCloudFront.distribution.distributionId;
      summary.priceClass = config.cloudfront.priceClass;
    }

    new cdk.CfnOutput(this, 'DeploymentSummary', {
      value: JSON.stringify(summary),
      description: 'Deployment Summary (JSON format)',
    });

    // 設定情報の出力（デバッグモード時）
    if (config.development.debugMode) {
      new cdk.CfnOutput(this, 'DebugConfiguration', {
        value: JSON.stringify({
          aurora: {
            minCapacity: config.aurora.minCapacity,
            maxCapacity: config.aurora.maxCapacity,
            autoPause: config.aurora.autoPause,
            backupRetentionDays: config.aurora.backupRetentionDays,
          },
          ec2: {
            instanceType: config.ec2.instanceType,
            allowedCidr: config.ec2.allowedCidr,
          },
          cloudfront: {
            priceClass: config.cloudfront.priceClass,
            customDomain: !!config.cloudfront.customDomainName,
          },
        }),
        description: 'Debug Configuration (JSON format)',
      });
    }
  }
}
