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

describe('Integration Tests', () => {
  let app: cdk.App;
  let stack: CloudFrontEc2AuroraWpCdkStack;
  let template: Template;

  beforeEach(() => {
    app = new cdk.App();
    stack = new CloudFrontEc2AuroraWpCdkStack(app, 'IntegrationTestStack');
    template = Template.fromStack(stack);
  });

  describe('Full Stack Integration', () => {
    test('should create all required resources', () => {
      // EC2 Resources
      template.hasResource('AWS::EC2::Instance', {});
      template.hasResource('AWS::EC2::SecurityGroup', {});
      template.hasResource('AWS::IAM::Role', {});
      template.hasResource('AWS::IAM::InstanceProfile', {});

      // Aurora Resources
      template.hasResource('AWS::RDS::DBCluster', {});
      template.hasResource('AWS::RDS::DBInstance', {});
      template.hasResource('AWS::SecretsManager::Secret', {});

      // CloudFront Resources
      template.hasResource('AWS::CloudFront::Distribution', {});
      template.hasResource('AWS::CloudFront::CachePolicy', {});
      template.hasResource('AWS::CloudFront::OriginRequestPolicy', {});
    });

    test('should create correct number of resources', () => {
      // Count major resource types
      template.resourceCountIs('AWS::EC2::Instance', 1);
      template.resourceCountIs('AWS::RDS::DBCluster', 1);
      template.resourceCountIs('AWS::CloudFront::Distribution', 1);
      template.resourceCountIs('AWS::SecretsManager::Secret', 1);
    });

    test('should create all required outputs', () => {
      const requiredOutputs = [
        'EC2PublicIP',
        'EC2PublicDnsName',
        'WordPressURL',
        'EC2InstanceId',
        'SSMConnectCommand',
        'EnvironmentInfo',
        'DirectEC2URL',
        'PostDeploymentSteps',
        'DeploymentSummary',
        'AuroraEndpoint',
        'AuroraSecretArn',
        'CloudFrontURL',
        'CloudFrontDomainName',
        'CloudFrontDistributionId',
      ];

      requiredOutputs.forEach((outputName) => {
        template.hasOutput(outputName, {});
      });
    });
  });

  describe('Security Integration', () => {
    test('should configure security groups correctly', () => {
      // EC2 Security Group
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

      // Aurora Security Group
      template.hasResourceProperties('AWS::EC2::SecurityGroup', {
        GroupDescription: 'Security group for Aurora MySQL Serverless',
      });
    });

    test('should configure IAM roles correctly', () => {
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

  describe('Network Integration', () => {
    test('should use default VPC', () => {
      // The stack should reference the default VPC
      // This is tested indirectly through the security groups and instances
      template.hasResource('AWS::EC2::Instance', {});
      template.hasResource('AWS::RDS::DBCluster', {});
    });

    test('should configure Aurora in private subnets when available', () => {
      template.hasResourceProperties('AWS::RDS::DBCluster', {
        DBSubnetGroupName: Match.anyValue(),
      });
    });
  });

  describe('Database Integration', () => {
    test('should configure Aurora with correct settings', () => {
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

    test('should create Secrets Manager secret for database credentials', () => {
      template.hasResourceProperties('AWS::SecretsManager::Secret', {
        GenerateSecretString: {
          ExcludeCharacters: ' %+~`#$&*()|[]{}:;<>?!\'/@"\\',
        },
      });
    });
  });

  describe('CDN Integration', () => {
    test('should configure CloudFront with correct origin', () => {
      template.hasResourceProperties('AWS::CloudFront::Distribution', {
        DistributionConfig: {
          DefaultRootObject: 'index.php',
          PriceClass: 'PriceClass_100',
          ViewerProtocolPolicy: 'redirect-to-https',
        },
      });
    });

    test('should create multiple cache policies', () => {
      template.resourceCountIs('AWS::CloudFront::CachePolicy', 3);
    });

    test('should configure WordPress-specific cache behaviors', () => {
      template.hasResourceProperties('AWS::CloudFront::Distribution', {
        DistributionConfig: {
          CacheBehaviors: Match.arrayWith([
            Match.objectLike({
              PathPattern: 'wp-admin/*',
            }),
            Match.objectLike({
              PathPattern: 'wp-content/uploads/*',
            }),
          ]),
        },
      });
    });
  });

  describe('WordPress Integration', () => {
    test('should include WordPress installation in UserData', () => {
      template.hasResourceProperties('AWS::EC2::Instance', {
        UserData: Match.stringLikeRegexp('.*wordpress.*'),
      });
    });

    test('should include PHP and Apache installation', () => {
      template.hasResourceProperties('AWS::EC2::Instance', {
        UserData: Match.stringLikeRegexp('.*httpd.*php.*'),
      });
    });

    test('should configure database connection in UserData', () => {
      template.hasResourceProperties('AWS::EC2::Instance', {
        UserData: Match.stringLikeRegexp('.*mysql.*'),
      });
    });
  });

  describe('Monitoring and Logging Integration', () => {
    test('should enable CloudWatch logs for Aurora', () => {
      template.hasResourceProperties('AWS::RDS::DBCluster', {
        EnableCloudwatchLogsExports: Match.arrayWith([
          'audit',
          'error',
          'general',
          'slowquery',
        ]),
      });
    });

    test('should enable Performance Insights', () => {
      template.hasResourceProperties('AWS::RDS::DBCluster', {
        EnablePerformanceInsights: true,
      });
    });
  });

  describe('Cost Optimization Integration', () => {
    test('should use Aurora Serverless v2 for cost optimization', () => {
      template.hasResourceProperties('AWS::RDS::DBCluster', {
        ServerlessV2ScalingConfiguration: {
          MinCapacity: 0.5,
          MaxCapacity: 2,
        },
      });
    });

    test('should use appropriate CloudFront price class', () => {
      template.hasResourceProperties('AWS::CloudFront::Distribution', {
        DistributionConfig: {
          PriceClass: 'PriceClass_100',
        },
      });
    });
  });

  describe('Deployment Outputs Integration', () => {
    test('should provide comprehensive deployment information', () => {
      template.hasOutput('EnvironmentInfo', {
        Description: 'Environment Configuration (JSON)',
      });

      template.hasOutput('DeploymentSummary', {
        Description: 'Deployment Summary (JSON format)',
      });

      template.hasOutput('PostDeploymentSteps', {
        Description: 'Post-deployment steps (JSON format)',
      });
    });

    test('should provide access URLs', () => {
      template.hasOutput('DirectEC2URL', {
        Description: 'WordPress サイトの直接EC2 URL',
      });

      template.hasOutput('CloudFrontURL', {
        Description: 'WordPress サイトのCloudFront URL',
      });
    });
  });
});
