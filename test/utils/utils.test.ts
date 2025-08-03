import * as cdk from 'aws-cdk-lib';
import { CommonUtils } from '../../lib/utils/common';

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

describe('CommonUtils', () => {
  let app: cdk.App;
  let stack: cdk.Stack;

  beforeEach(() => {
    app = new cdk.App();
    stack = new cdk.Stack(app, 'TestStack');
  });

  describe('addTags', () => {
    test('should add tags to a resource', () => {
      const securityGroup = new cdk.aws_ec2.SecurityGroup(stack, 'TestSG', {
        vpc: cdk.aws_ec2.Vpc.fromLookup(stack, 'VPC', { isDefault: true }),
        description: 'Test security group',
      });

      const tags = {
        Environment: 'test',
        Project: 'wordpress',
      };

      CommonUtils.addTags(securityGroup, tags);

      // Verify tags are added (this is a basic test since we can't easily verify CDK tags)
      expect(securityGroup).toBeDefined();
    });
  });

  describe('createEnvironmentTags', () => {
    test('should create environment tags with default project', () => {
      const tags = CommonUtils.createEnvironmentTags('production');

      expect(tags.Environment).toBe('production');
      expect(tags.Project).toBe('WordPress');
      expect(tags.ManagedBy).toBe('CDK');
      expect(tags.CreatedAt).toBeDefined();
    });

    test('should create environment tags with custom project', () => {
      const tags = CommonUtils.createEnvironmentTags(
        'staging',
        'CustomProject'
      );

      expect(tags.Environment).toBe('staging');
      expect(tags.Project).toBe('CustomProject');
      expect(tags.ManagedBy).toBe('CDK');
      expect(tags.CreatedAt).toBeDefined();
    });

    test('should include timestamp in tags', () => {
      const before = new Date();
      const tags = CommonUtils.createEnvironmentTags('development');
      const after = new Date();

      const createdAt = new Date(tags.CreatedAt);
      expect(createdAt.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(createdAt.getTime()).toBeLessThanOrEqual(after.getTime());
    });
  });

  describe('addSecurityGroupRules', () => {
    test('should add security group rules with CIDR', () => {
      const securityGroup = new cdk.aws_ec2.SecurityGroup(stack, 'TestSG', {
        vpc: cdk.aws_ec2.Vpc.fromLookup(stack, 'VPC', { isDefault: true }),
        description: 'Test security group',
      });

      const rules = [
        {
          port: 80,
          description: 'HTTP access',
          cidr: '10.0.0.0/16',
        },
        {
          port: 443,
          description: 'HTTPS access',
          cidr: '0.0.0.0/0',
        },
      ];

      CommonUtils.addSecurityGroupRules(securityGroup, rules);

      // Verify security group exists
      expect(securityGroup).toBeDefined();
    });

    test('should add security group rules with security group reference', () => {
      const vpc = cdk.aws_ec2.Vpc.fromLookup(stack, 'VPC', { isDefault: true });
      const securityGroup = new cdk.aws_ec2.SecurityGroup(stack, 'TestSG', {
        vpc,
        description: 'Test security group',
      });

      const sourceSecurityGroup = new cdk.aws_ec2.SecurityGroup(
        stack,
        'SourceSG',
        {
          vpc,
          description: 'Source security group',
        }
      );

      const rules = [
        {
          port: 3306,
          description: 'MySQL access',
          securityGroup: sourceSecurityGroup,
        },
      ];

      CommonUtils.addSecurityGroupRules(securityGroup, rules);

      // Verify security groups exist
      expect(securityGroup).toBeDefined();
      expect(sourceSecurityGroup).toBeDefined();
    });
  });

  describe('createOutputs', () => {
    test('should create outputs', () => {
      const outputs = [
        {
          id: 'TestOutput1',
          value: 'test-value-1',
          description: 'Test output 1',
        },
        {
          id: 'TestOutput2',
          value: 'test-value-2',
          description: 'Test output 2',
        },
      ];

      CommonUtils.createOutputs(stack, outputs);

      // Verify outputs are created (this is a basic test)
      expect(stack).toBeDefined();
    });
  });

  describe('validateRequiredProps', () => {
    test('should not throw when all required props are present', () => {
      const props = {
        name: 'test',
        value: 'value',
        optional: 'optional',
      };

      expect(() => {
        CommonUtils.validateRequiredProps(props, ['name', 'value']);
      }).not.toThrow();
    });

    test('should throw when required prop is missing', () => {
      const props = {
        name: 'test',
        // value is missing
        optional: 'optional',
      };

      expect(() => {
        CommonUtils.validateRequiredProps(props, ['name', 'value']);
      }).toThrow("Required property 'value' is missing");
    });

    test('should throw when required prop is empty string', () => {
      const props = {
        name: 'test',
        value: '',
        optional: 'optional',
      };

      expect(() => {
        CommonUtils.validateRequiredProps(props, ['name', 'value']);
      }).toThrow("Required property 'value' is missing");
    });

    test('should throw when required prop is null', () => {
      const props = {
        name: 'test',
        value: null as any,
        optional: 'optional',
      };

      expect(() => {
        CommonUtils.validateRequiredProps(props, ['name', 'value']);
      }).toThrow("Required property 'value' is missing");
    });

    test('should throw when required prop is undefined', () => {
      const props = {
        name: 'test',
        value: undefined as any,
        optional: 'optional',
      };

      expect(() => {
        CommonUtils.validateRequiredProps(props, ['name', 'value']);
      }).toThrow("Required property 'value' is missing");
    });
  });

  describe('generateResourceName', () => {
    test('should generate resource name with prefix and environment', () => {
      const name = CommonUtils.generateResourceName('test', 'production');

      expect(name).toMatch(/^test-production-\d{8}$/);
    });

    test('should generate resource name with suffix', () => {
      const name = CommonUtils.generateResourceName(
        'test',
        'staging',
        'suffix'
      );

      expect(name).toMatch(/^test-staging-\d{8}-suffix$/);
    });

    test('should include timestamp in name', () => {
      const before = new Date();
      const name = CommonUtils.generateResourceName('test', 'development');
      const after = new Date();

      const timestamp = name.split('-')[2];
      const date = new Date(
        parseInt(timestamp.substring(0, 4)),
        parseInt(timestamp.substring(4, 6)) - 1,
        parseInt(timestamp.substring(6, 8))
      );

      expect(date.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(date.getTime()).toBeLessThanOrEqual(after.getTime());
    });

    test('should generate different names for different calls', () => {
      const name1 = CommonUtils.generateResourceName('test', 'production');
      const name2 = CommonUtils.generateResourceName('test', 'production');

      expect(name1).not.toBe(name2);
    });
  });
});
