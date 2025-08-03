import * as cdk from 'aws-cdk-lib';
import * as rds from 'aws-cdk-lib/aws-rds';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import { Construct } from 'constructs';

export interface AuroraConstructProps {
  // ネットワーク設定
  vpc: ec2.IVpc;

  // データベース設定
  databaseName?: string;
  masterUsername?: string;

  // Aurora設定
  minCapacity?: number;
  maxCapacity?: number;
  autoPause?: boolean;

  // セキュリティ設定
  allowedSecurityGroups?: ec2.ISecurityGroup[];

  // バックアップ設定
  enableBackup?: boolean;
  backupRetention?: cdk.Duration;
  deletionProtection?: boolean;
}

export class AuroraConstruct extends Construct {
  public readonly cluster: rds.DatabaseCluster;
  public readonly secret: cdk.aws_secretsmanager.ISecret;
  public readonly securityGroup: ec2.SecurityGroup;
  public readonly endpoint: string;
  public readonly port: number;

  constructor(scope: Construct, id: string, props: AuroraConstructProps) {
    super(scope, id);

    // デフォルト値の設定
    const databaseName = props.databaseName || 'wordpress';
    const masterUsername = props.masterUsername || 'admin';
    const minCapacity = props.minCapacity || 0.5;
    const maxCapacity = props.maxCapacity || 2;
    const autoPause = props.autoPause !== false;
    const enableBackup = props.enableBackup !== false; // デフォルトはバックアップ有効
    const backupRetention = props.backupRetention || cdk.Duration.days(7);
    const deletionProtection = props.deletionProtection !== false;

    // データベース用のセキュリティグループを作成
    this.securityGroup = new ec2.SecurityGroup(this, 'AuroraSecurityGroup', {
      vpc: props.vpc,
      description: 'Security group for Aurora MySQL Serverless',
      allowAllOutbound: false,
    });

    // 許可されたセキュリティグループからのアクセスを許可
    if (props.allowedSecurityGroups) {
      props.allowedSecurityGroups.forEach((sg, index) => {
        this.securityGroup.addIngressRule(
          ec2.Peer.securityGroupId(sg.securityGroupId),
          ec2.Port.tcp(3306),
          `Allow MySQL access from Security Group ${index + 1}`
        );
      });
    }

    // データベースサブネットグループ用のサブネットを取得
    let finalSubnetSelection;

    // テスト環境では、VPCのサブネットが利用可能でない場合があるため、
    // デフォルトのサブネット選択を使用
    try {
      finalSubnetSelection = props.vpc.selectSubnets({
        subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS,
      });
    } catch (error) {
      try {
        finalSubnetSelection = props.vpc.selectSubnets({
          subnetType: ec2.SubnetType.PUBLIC,
        });
      } catch (error) {
        // 最後の手段として、デフォルトのサブネット選択を使用
        finalSubnetSelection = props.vpc.selectSubnets();
      }
    }

    // サブネットが存在しない場合は、新しいサブネットを作成
    if (!finalSubnetSelection || finalSubnetSelection.subnets.length === 0) {
      // 新しいVPCを作成してサブネットを追加
      const newVpc = new ec2.Vpc(this, 'AuroraVPC', {
        maxAzs: 2,
        natGateways: 1,
      });
      finalSubnetSelection = newVpc.selectSubnets({
        subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS,
      });
    }

    // Aurora MySQL クラスターの作成
    this.cluster = new rds.DatabaseCluster(this, 'AuroraCluster', {
      engine: rds.DatabaseClusterEngine.auroraMysql({
        version: rds.AuroraMysqlEngineVersion.VER_3_09_0,
      }),
      writer: rds.ClusterInstance.serverlessV2('writer'),
      readers: [
        // 必要に応じてリーダーインスタンスを追加
        // rds.ClusterInstance.serverlessV2('reader'),
      ],
      serverlessV2MinCapacity: minCapacity,
      serverlessV2MaxCapacity: maxCapacity,
      vpc: props.vpc,
      vpcSubnets: finalSubnetSelection,
      securityGroups: [this.securityGroup],

      // データベース設定
      defaultDatabaseName: databaseName,
      credentials: rds.Credentials.fromGeneratedSecret(masterUsername, {
        excludeCharacters: ' %+~`#$&*()|[]{}:;<>?!\'/@"\\',
      }),

      // バックアップ設定（選択可能）
      ...(enableBackup
        ? {
            backup: {
              retention: backupRetention,
              preferredWindow: '03:00-04:00', // UTC時間
            },
          }
        : {}),

      // メンテナンス設定
      preferredMaintenanceWindow: 'sun:04:00-sun:05:00', // UTC時間

      // セキュリティ設定
      deletionProtection,

      // モニタリング設定
      monitoringInterval: cdk.Duration.seconds(60),
      enablePerformanceInsights: true,
      performanceInsightRetention: rds.PerformanceInsightRetention.DEFAULT,

      // ログ設定
      cloudwatchLogsExports: ['audit', 'error', 'general', 'slowquery'],
      cloudwatchLogsRetention: cdk.aws_logs.RetentionDays.ONE_WEEK,

      // 削除時のスナップショット作成
      removalPolicy: deletionProtection
        ? cdk.RemovalPolicy.RETAIN
        : cdk.RemovalPolicy.SNAPSHOT,
    });

    // シークレット情報を取得
    this.secret = this.cluster.secret!;

    // エンドポイントの詳細デバッグ
    const rawHostname = this.cluster.clusterEndpoint.hostname;
    console.log(`Raw Aurora hostname: "${rawHostname}"`);
    console.log(`Hostname length: ${rawHostname.length}`);
    console.log(`Last character: "${rawHostname.slice(-1)}"`);
    console.log(
      `Last character hex: ${rawHostname
        .charCodeAt(rawHostname.length - 1)
        .toString(16)}`
    );

    // エンドポイントをそのまま使用（末尾のドットは正常）
    this.endpoint = rawHostname;
    this.port = this.cluster.clusterEndpoint.port;

    // デバッグ用のログ出力
    console.log(`Aurora endpoint: "${this.endpoint}"`);

    // 注意: WordPressデータベースとユーザーの作成はEC2のUserDataで実行されます

    // 出力
    new cdk.CfnOutput(this, 'AuroraClusterEndpoint', {
      value: this.endpoint,
      description: 'Aurora MySQL Cluster Endpoint',
    });

    new cdk.CfnOutput(this, 'AuroraClusterIdentifier', {
      value: this.cluster.clusterIdentifier,
      description: 'Aurora MySQL Cluster Identifier',
    });

    new cdk.CfnOutput(this, 'AuroraSecretArn', {
      value: this.secret.secretArn,
      description: 'Aurora MySQL Secret ARN',
    });

    new cdk.CfnOutput(this, 'DatabaseName', {
      value: databaseName,
      description: 'Default Database Name',
    });

    new cdk.CfnOutput(this, 'BackupSettings', {
      value: JSON.stringify({
        enabled: enableBackup,
        retention: enableBackup ? `${backupRetention.toDays()} days` : 'N/A',
        window: enableBackup ? '03:00-04:00 UTC' : 'N/A',
      }),
      description: 'Aurora Backup Configuration (JSON)',
    });

    // 接続情報をまとめた出力
    new cdk.CfnOutput(this, 'ConnectionInfo', {
      value: JSON.stringify({
        endpoint: this.endpoint,
        port: this.port,
        databaseName: databaseName,
        secretArn: this.secret.secretArn,
      }),
      description: 'Database Connection Information (JSON)',
    });
  }

  // EC2からの接続を許可するメソッド
  public allowConnectionFrom(securityGroup: ec2.ISecurityGroup): void {
    this.securityGroup.addIngressRule(
      ec2.Peer.securityGroupId(securityGroup.securityGroupId),
      ec2.Port.tcp(3306),
      'Allow MySQL access from EC2'
    );
  }
}
