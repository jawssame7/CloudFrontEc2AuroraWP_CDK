import * as cdk from 'aws-cdk-lib';
import { IAMConstruct } from '../../lib/construct/iam-construct';

describe('IAMConstruct', () => {
  let app: cdk.App;
  let stack: cdk.Stack;

  beforeEach(() => {
    app = new cdk.App();
    stack = new cdk.Stack(app, 'TestStack');
  });

  test('should expose role property', () => {
    const iamConstruct = new IAMConstruct(stack, 'TestIAM');
    expect(iamConstruct.role).toBeDefined();
  });
});
