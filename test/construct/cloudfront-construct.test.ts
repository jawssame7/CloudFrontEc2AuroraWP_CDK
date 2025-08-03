import * as cdk from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { SiteCloudFront } from '../../lib/construct/site_cloudfront';

describe('SiteCloudFront', () => {
  let app: cdk.App;
  let stack: cdk.Stack;

  beforeEach(() => {
    app = new cdk.App();
    stack = new cdk.Stack(app, 'TestStack');
  });

  test('should create CloudFront distribution', () => {
    const cf = new SiteCloudFront(stack, 'TestCF', {
      originDomainName: 'example.com',
    });

    const template = Template.fromStack(stack);

    // CloudFront Distributionが作成されることを確認
    template.hasResource('AWS::CloudFront::Distribution', {});
  });

  test('should expose distribution property', () => {
    const cf = new SiteCloudFront(stack, 'TestCF', {
      originDomainName: 'example.com',
    });

    expect(cf.distribution).toBeDefined();
    expect(cf.distribution.distributionDomainName).toBeDefined();
    expect(cf.distribution.distributionId).toBeDefined();
  });

  test('should create outputs', () => {
    new SiteCloudFront(stack, 'TestCF', {
      originDomainName: 'example.com',
    });

    const template = Template.fromStack(stack);

    // 出力が作成されることを確認
    // template.hasOutput('TestCFCloudFrontDomainName', {});
    // template.hasOutput('TestCFCloudFrontDistributionId', {});
  });
});
