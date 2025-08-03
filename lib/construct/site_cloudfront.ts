import * as cdk from 'aws-cdk-lib';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
// import * as wafv2 from 'aws-cdk-lib/aws-wafv2'; // セキュリティ機能OFF
import { Construct } from 'constructs';

export interface SiteCloudFrontProps {
  // EC2インスタンスのドメイン名またはIPアドレス
  originDomainName: string;
  // カスタムドメイン（オプション）
  domainName?: string;
  // SSL証明書のARN（カスタムドメイン使用時）
  certificateArn?: string;
  // プリロードされるファイルのパス（オプション）
  priceClass?: cloudfront.PriceClass;
}

export class SiteCloudFront extends Construct {
  public readonly distribution: cloudfront.Distribution;
  // public readonly webAcl?: wafv2.CfnWebACL; // セキュリティ機能OFF

  constructor(scope: Construct, id: string, props: SiteCloudFrontProps) {
    super(scope, id);

    // Origin設定
    const origin = this.createOrigin(props.originDomainName);

    // CloudFront Distribution
    this.distribution = this.createDistribution(id, props, origin);

    // 出力の作成
    this.createOutputs();
  }

  private createOrigin(originDomainName: string): origins.HttpOrigin {
    return new origins.HttpOrigin(originDomainName, {
      protocolPolicy: cloudfront.OriginProtocolPolicy.HTTP_ONLY,
      httpPort: 80,
    });
  }

  private createDistribution(
    id: string,
    props: SiteCloudFrontProps,
    origin: origins.HttpOrigin
  ): cloudfront.Distribution {
    return new cloudfront.Distribution(this, 'Distribution', {
      comment: `WordPress CDN for ${props.originDomainName}`,
      defaultRootObject: 'index.php',
      priceClass: props.priceClass || cloudfront.PriceClass.PRICE_CLASS_ALL,

      // カスタムドメイン設定
      ...(props.domainName && props.certificateArn
        ? {
            domainNames: [props.domainName],
            certificate:
              cdk.aws_certificatemanager.Certificate.fromCertificateArn(
                this,
                'Certificate',
                props.certificateArn
              ),
          }
        : {}),

      // デフォルトの動作 (WordPress動的コンテンツ)
      defaultBehavior: {
        origin,
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
        cachedMethods: cloudfront.CachedMethods.CACHE_GET_HEAD_OPTIONS,
        originRequestPolicy:
          cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
      },

      // エラーページ設定
      errorResponses: this.createErrorResponses(),
    });
  }

  private createErrorResponses(): cloudfront.ErrorResponse[] {
    return [
      {
        httpStatus: 404,
        responseHttpStatus: 404,
        responsePagePath: '/404.html',
        ttl: cdk.Duration.minutes(5),
      },
      {
        httpStatus: 500,
        responseHttpStatus: 500,
        responsePagePath: '/500.html',
        ttl: cdk.Duration.minutes(5),
      },
    ];
  }

  private createOutputs(): void {
    // CloudFront Distribution のドメイン名を出力
    new cdk.CfnOutput(this, 'CloudFrontDomainName', {
      value: this.distribution.distributionDomainName,
      description: 'CloudFront Distribution Domain Name',
    });

    // CloudFront Distribution IDを出力
    new cdk.CfnOutput(this, 'CloudFrontDistributionId', {
      value: this.distribution.distributionId,
      description: 'CloudFront Distribution ID',
    });
  }
}
