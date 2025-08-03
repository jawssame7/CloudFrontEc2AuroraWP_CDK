import * as cdk from 'aws-cdk-lib';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import { AuroraConstruct } from '../../lib/construct/aurora-construct';

describe('AuroraConstruct', () => {
  let app: cdk.App;
  let stack: cdk.Stack;
  let mockVpc: ec2.IVpc;

  beforeEach(() => {
    app = new cdk.App();
    stack = new cdk.Stack(app, 'TestStack', {
      env: { account: '123456789012', region: 'us-east-1' },
    });

    // テスト用のVPCを作成（Privateサブネットを含む）
    mockVpc = new ec2.Vpc(stack, 'TestVPC', {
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
  });

  test('should expose cluster property', () => {
    const aurora = new AuroraConstruct(stack, 'TestAurora', {
      vpc: mockVpc,
    });
    expect(aurora.cluster).toBeDefined();
  });

  test('should expose secret property', () => {
    const aurora = new AuroraConstruct(stack, 'TestAurora', {
      vpc: mockVpc,
    });
    expect(aurora.secret).toBeDefined();
  });

  test('should expose security group property', () => {
    const aurora = new AuroraConstruct(stack, 'TestAurora', {
      vpc: mockVpc,
    });
    expect(aurora.securityGroup).toBeDefined();
  });

  test('should expose endpoint and port', () => {
    const aurora = new AuroraConstruct(stack, 'TestAurora', {
      vpc: mockVpc,
    });
    expect(aurora.endpoint).toBeDefined();
    expect(aurora.port).toBeDefined();
  });
});
