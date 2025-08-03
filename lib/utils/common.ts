import * as cdk from 'aws-cdk-lib';
import { IConstruct } from 'constructs';

/**
 * 共通のユーティリティ関数
 */
export class CommonUtils {
  /**
   * タグを設定する
   */
  static addTags(resource: IConstruct, tags: Record<string, string>): void {
    Object.entries(tags).forEach(([key, value]) => {
      cdk.Tags.of(resource).add(key, value);
    });
  }

  /**
   * 環境に応じたタグを生成
   */
  static createEnvironmentTags(
    environment: string,
    project: string = 'WordPress'
  ): Record<string, string> {
    return {
      Environment: environment,
      Project: project,
      ManagedBy: 'CDK',
      CreatedAt: new Date().toISOString(),
    };
  }

  /**
   * セキュリティグループのルールを追加
   */
  static addSecurityGroupRules(
    securityGroup: cdk.aws_ec2.SecurityGroup,
    rules: Array<{
      port: number;
      description: string;
      cidr?: string;
      securityGroup?: cdk.aws_ec2.ISecurityGroup;
    }>
  ): void {
    rules.forEach((rule) => {
      if (rule.cidr) {
        securityGroup.addIngressRule(
          cdk.aws_ec2.Peer.ipv4(rule.cidr),
          cdk.aws_ec2.Port.tcp(rule.port),
          rule.description
        );
      } else if (rule.securityGroup) {
        securityGroup.addIngressRule(
          cdk.aws_ec2.Peer.securityGroupId(rule.securityGroup.securityGroupId),
          cdk.aws_ec2.Port.tcp(rule.port),
          rule.description
        );
      }
    });
  }

  /**
   * ログ出力を生成
   */
  static createOutputs(
    scope: cdk.Stack,
    outputs: Array<{
      id: string;
      value: string;
      description: string;
    }>
  ): void {
    outputs.forEach((output) => {
      new cdk.CfnOutput(scope, output.id, {
        value: output.value,
        description: output.description,
      });
    });
  }

  /**
   * 設定の検証
   */
  static validateRequiredProps(props: any, requiredProps: string[]): void {
    requiredProps.forEach((prop) => {
      if (!props[prop]) {
        throw new Error(`Required property '${prop}' is missing`);
      }
    });
  }

  /**
   * リソース名を生成
   */
  static generateResourceName(
    prefix: string,
    environment: string,
    suffix?: string
  ): string {
    const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return `${prefix}-${environment}-${timestamp}${suffix ? `-${suffix}` : ''}`;
  }
}
