import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ITranslationProvider,
} from '../contracts';
import { DefaultTranslationProviderService } from './default-translation-provider.service';

@Injectable()
export class TranslationProviderFactory {
  constructor(
    private readonly configService: ConfigService,
    private readonly defaultProvider: DefaultTranslationProviderService,
  ) {}

  getProvider(providerName?: string): ITranslationProvider {
    const configuredProvider = String(
      providerName ||
        this.configService.get<string>('DEFAULT_TRANSLATION_PROVIDER') ||
        'default',
    )
      .trim()
      .toLowerCase();

    switch (configuredProvider) {
      case 'google':
      case 'deepl':
      case 'openai':
      case 'baidu':
      case 'tencent':
      case 'default':
      default:
        return this.defaultProvider;
    }
  }
}
