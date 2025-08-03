import * as cdk from 'aws-cdk-lib';
import { KeyPairConstruct } from '../../lib/construct/key-pair-construct';

describe('KeyPairConstruct', () => {
  let app: cdk.App;
  let stack: cdk.Stack;

  beforeEach(() => {
    app = new cdk.App();
    stack = new cdk.Stack(app, 'TestStack');
  });

  test('should expose key pair name property', () => {
    const keyPairConstruct = new KeyPairConstruct(stack, 'TestKeyPair', {
      createKeyPair: true,
      keyPairName: 'test-keypair',
    });
    expect(keyPairConstruct.keyPairName).toBe('test-keypair');
  });

  test('should expose key pair resource when created', () => {
    const keyPairConstruct = new KeyPairConstruct(stack, 'TestKeyPair', {
      createKeyPair: true,
      keyPairName: 'test-keypair',
    });
    expect(keyPairConstruct.keyPair).toBeDefined();
  });

  test('should not expose key pair resource when not created', () => {
    const noKeyPairConstruct = new KeyPairConstruct(stack, 'NoKeyPair', {
      createKeyPair: false,
    });
    expect(noKeyPairConstruct.keyPair).toBeUndefined();
  });
});
