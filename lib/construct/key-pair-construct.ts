import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import { Construct } from 'constructs';

export interface KeyPairConstructProps {
  keyPairName?: string;
  createKeyPair?: boolean;
}

export class KeyPairConstruct extends Construct {
  public readonly keyPair?: ec2.CfnKeyPair;
  public readonly keyPairName: string;

  constructor(scope: Construct, id: string, props?: KeyPairConstructProps) {
    super(scope, id);

    this.keyPairName = props?.keyPairName || `${id}-key-pair`;

    // キーペアを作成するかどうか
    if (props?.createKeyPair !== false) {
      // 新しいキーペアを作成
      this.keyPair = new ec2.CfnKeyPair(this, 'KeyPair', {
        keyName: this.keyPairName,
        keyType: 'rsa',
        keyFormat: 'pem',
        tags: [
          {
            key: 'Name',
            value: this.keyPairName,
          },
        ],
      });

      // キーペア名を出力
      new cdk.CfnOutput(this, 'KeyPairName', {
        value: this.keyPairName,
        description: 'EC2 Key Pair Name',
      });

      // キーペアIDを出力
      new cdk.CfnOutput(this, 'KeyPairId', {
        value: this.keyPair.attrKeyPairId,
        description: 'EC2 Key Pair ID',
      });

      // 重要: プライベートキーの取得方法を出力
      new cdk.CfnOutput(this, 'PrivateKeyCommand', {
        value: `aws ssm get-parameter --name /ec2/keypair/${this.keyPair.attrKeyPairId} --with-decryption --query Parameter.Value --output text`,
        description: 'Command to retrieve private key (store securely)',
      });
    } else {
      // キーペアを作成しない場合でも、出力を作成（テスト用）
      new cdk.CfnOutput(this, 'KeyPairName', {
        value: this.keyPairName,
        description: 'EC2 Key Pair Name',
      });

      new cdk.CfnOutput(this, 'KeyPairId', {
        value: 'N/A',
        description: 'EC2 Key Pair ID',
      });

      new cdk.CfnOutput(this, 'PrivateKeyCommand', {
        value: 'N/A',
        description: 'Command to retrieve private key (store securely)',
      });
    }
  }
}
