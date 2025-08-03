import * as cdk from 'aws-cdk-lib';
import { Template, Match } from 'aws-cdk-lib/assertions';
import { CloudFrontEc2AuroraWpCdkStack } from '../lib/cloud_front_ec2_aurora_wp_cdk-stack';

// Mock VPC for testing
jest.mock('aws-cdk-lib/aws-ec2', () => {
  const original = jest.requireActual('aws-cdk-lib/aws-ec2');
  const mockSubnets = [
    { subnetId: 'subnet-12345678', availabilityZone: 'us-east-1a' },
    { subnetId: 'subnet-87654321', availabilityZone: 'us-east-1b' },
  ];

  const mockVpc = {
    vpcId: 'vpc-12345678',
    publicSubnets: mockSubnets,
    privateSubnets: mockSubnets,
    selectSubnets: jest.fn().mockReturnValue({
      subnets: mockSubnets,
    }),
  };

  return {
    ...original,
    Vpc: {
      ...original.Vpc,
      fromLookup: jest.fn().mockReturnValue(mockVpc),
    },
  };
});

describe('CloudFrontEc2AuroraWpCdkStack', () => {
  let app: cdk.App;
  let stack: CloudFrontEc2AuroraWpCdkStack;
  let template: Template;

  beforeEach(() => {
    app = new cdk.App();
    stack = new CloudFrontEc2AuroraWpCdkStack(app, 'TestStack');
    template = Template.fromStack(stack);
  });

  describe('EC2 Instance', () => {
    test('should create EC2 instance with correct properties', () => {
      template.hasResourceProperties('AWS::EC2::Instance', {
        InstanceType: 't3.micro',
        ImageId: Match.anyValue(),
        SecurityGroupIds: Match.anyValue(),
        IamInstanceProfile: Match.anyValue(),
        UserData: Match.anyValue(),
      });
    });

    test('should create security group for EC2', () => {
      template.hasResourceProperties('AWS::EC2::SecurityGroup', {
        GroupDescription: 'Security group for WordPress EC2 instance',
        SecurityGroupIngress: Match.arrayWith([
          Match.objectLike({
            IpProtocol: 'tcp',
            FromPort: 22,
            ToPort: 22,
          }),
          Match.objectLike({
            IpProtocol: 'tcp',
            FromPort: 80,
            ToPort: 80,
          }),
          Match.objectLike({
            IpProtocol: 'tcp',
            FromPort: 443,
            ToPort: 443,
          }),
        ]),
      });
    });

    test('should create IAM role for EC2', () => {
      template.hasResourceProperties('AWS::IAM::Role', {
        AssumeRolePolicyDocument: {
          Statement: Match.arrayWith([
            Match.objectLike({
              Action: 'sts:AssumeRole',
              Effect: 'Allow',
              Principal: {
                Service: 'ec2.amazonaws.com',
              },
            }),
          ]),
        },
      });
    });
  });

  describe('Aurora Database', () => {
    test('should create Aurora cluster with correct properties', () => {
      template.hasResourceProperties('AWS::RDS::DBCluster', {
        Engine: 'aurora-mysql',
        DatabaseName: 'wordpress',
        ServerlessV2ScalingConfiguration: {
          MinCapacity: 0.5,
          MaxCapacity: 2,
        },
        BackupRetentionPeriod: 7,
        DeletionProtection: false,
      });
    });

    test('should create Aurora security group', () => {
      template.hasResourceProperties('AWS::EC2::SecurityGroup', {
        GroupDescription: 'Security group for Aurora MySQL Serverless',
        SecurityGroupEgress: [],
      });
    });

    test('should create Secrets Manager secret', () => {
      template.hasResourceProperties('AWS::SecretsManager::Secret', {
        GenerateSecretString: {
          ExcludeCharacters: ' %+~`#$&*()|[]{}:;<>?!\'/@"\\',
        },
      });
    });
  });

  describe('CloudFront Distribution', () => {
    test('should create CloudFront distribution', () => {
      template.hasResourceProperties('AWS::CloudFront::Distribution', {
        DistributionConfig: {
          DefaultRootObject: 'index.php',
          PriceClass: 'PriceClass_100',
          ViewerProtocolPolicy: 'redirect-to-https',
        },
      });
    });

    test('should create cache policies', () => {
      template.hasResourceProperties('AWS::CloudFront::CachePolicy', {
        CachePolicyConfig: {
          Name: Match.stringLikeRegexp('.*-static-cache-policy'),
          DefaultTTL: 2592000, // 30 days
        },
      });

      template.hasResourceProperties('AWS::CloudFront::CachePolicy', {
        CachePolicyConfig: {
          Name: Match.stringLikeRegexp('.*-dynamic-cache-policy'),
          DefaultTTL: 300, // 5 minutes
        },
      });
    });

    test('should create origin request policy', () => {
      template.hasResourceProperties('AWS::CloudFront::OriginRequestPolicy', {
        OriginRequestPolicyConfig: {
          Name: Match.stringLikeRegexp('.*-wordpress-origin-request-policy'),
        },
      });
    });
  });

  describe('Outputs', () => {
    test('should create required outputs', () => {
      template.hasOutput('EC2PublicIP', {});
      template.hasOutput('EC2PublicDnsName', {});
      template.hasOutput('WordPressURL', {});
      template.hasOutput('EC2InstanceId', {});
      template.hasOutput('SSMConnectCommand', {});
      template.hasOutput('EnvironmentInfo', {});
      template.hasOutput('DirectEC2URL', {});
      template.hasOutput('PostDeploymentSteps', {});
      template.hasOutput('DeploymentSummary', {});
    });
  });

  describe('Resource Counts', () => {
    test('should create expected number of resources', () => {
      // EC2関連
      template.resourceCountIs('AWS::EC2::Instance', 1);
      template.resourceCountIs('AWS::EC2::SecurityGroup', 2); // EC2 + Aurora
      template.resourceCountIs('AWS::IAM::Role', 1);
      template.resourceCountIs('AWS::IAM::InstanceProfile', 1);

      // Aurora関連
      template.resourceCountIs('AWS::RDS::DBCluster', 1);
      template.resourceCountIs('AWS::RDS::DBInstance', 1);
      template.resourceCountIs('AWS::SecretsManager::Secret', 1);

      // CloudFront関連
      template.resourceCountIs('AWS::CloudFront::Distribution', 1);
      template.resourceCountIs('AWS::CloudFront::CachePolicy', 3);
      template.resourceCountIs('AWS::CloudFront::OriginRequestPolicy', 1);
    });
  });
});
