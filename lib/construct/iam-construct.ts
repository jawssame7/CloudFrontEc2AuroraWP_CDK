import * as cdk from 'aws-cdk-lib';
import * as iam from 'aws-cdk-lib/aws-iam';
import { Construct } from 'constructs';

export class IAMConstruct extends Construct {
  public readonly role: iam.Role;
  public readonly instanceProfile: iam.CfnInstanceProfile;

  constructor(scope: Construct, id: string) {
    super(scope, id);

    // EC2インスタンス用のIAMロールを作成
    this.role = new iam.Role(this, 'EC2Role', {
      assumedBy: new iam.ServicePrincipal('ec2.amazonaws.com'),
      description: 'IAM role for WordPress EC2 instance',
      managedPolicies: [
        // SSM経由でのアクセスを可能にする
        iam.ManagedPolicy.fromAwsManagedPolicyName(
          'AmazonSSMManagedInstanceCore'
        ),
        // CloudWatchエージェント用
        iam.ManagedPolicy.fromAwsManagedPolicyName(
          'CloudWatchAgentServerPolicy'
        ),
      ],
      inlinePolicies: {
        EC2WordPressPolicy: new iam.PolicyDocument({
          statements: [
            // S3アクセス権（ログやバックアップ用）
            new iam.PolicyStatement({
              effect: iam.Effect.ALLOW,
              actions: [
                's3:GetObject',
                's3:PutObject',
                's3:DeleteObject',
                's3:ListBucket',
              ],
              resources: ['*'], // 必要に応じて特定のバケットに制限
            }),
            // CloudWatch Logs
            new iam.PolicyStatement({
              effect: iam.Effect.ALLOW,
              actions: [
                'logs:CreateLogGroup',
                'logs:CreateLogStream',
                'logs:PutLogEvents',
                'logs:DescribeLogStreams',
              ],
              resources: ['*'],
            }),
            // EC2の基本的な操作
            new iam.PolicyStatement({
              effect: iam.Effect.ALLOW,
              actions: [
                'ec2:DescribeInstances',
                'ec2:DescribeInstanceStatus',
                'ec2:DescribeTags',
              ],
              resources: ['*'],
            }),
          ],
        }),
      },
    });

    // Instance Profileを作成
    this.instanceProfile = new iam.CfnInstanceProfile(
      this,
      'EC2InstanceProfile',
      {
        roles: [this.role.roleName],
      }
    );

    // IAMロールのARNを出力
    new cdk.CfnOutput(this, 'IAMRoleArn', {
      value: this.role.roleArn,
      description: 'EC2 Instance IAM Role ARN',
    });
  }
}
