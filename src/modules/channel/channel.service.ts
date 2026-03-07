import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ChannelBinding } from './channel.entity';

@Injectable()
export class ChannelService {
  constructor(
    @InjectRepository(ChannelBinding)
    private readonly channelRepository: Repository<ChannelBinding>,
  ) {}

  async list(): Promise<ChannelBinding[]> {
    return this.channelRepository.find({ order: { id: 'DESC' } });
  }

  async create(input: {
    channelType: string;
    storeName: string;
    storeCode: string;
  }): Promise<ChannelBinding> {
    const channelType = String(input.channelType || '').trim();
    const storeName = String(input.storeName || '').trim();
    const storeCode = String(input.storeCode || '').trim();
    const normalizedChannelType = channelType.toLowerCase();
    const normalizedStoreCode = storeCode.toLowerCase();

    const existing = await this.channelRepository
      .createQueryBuilder('channel')
      .where('LOWER(channel.channelType) = :channelType', { channelType: normalizedChannelType })
      .andWhere('LOWER(channel.storeCode) = :storeCode', { storeCode: normalizedStoreCode })
      .getOne();
    if (existing) {
      throw new BadRequestException('该渠道账号已存在');
    }

    const item = this.channelRepository.create({
      channelType,
      storeName,
      storeCode,
      connected: false,
    });
    return this.channelRepository.save(item);
  }

  async toggle(id: number): Promise<ChannelBinding | null> {
    const item = await this.channelRepository.findOne({ where: { id } });
    if (!item) return null;
    item.connected = !item.connected;
    return this.channelRepository.save(item);
  }

  async delete(id: number): Promise<boolean> {
    const result = await this.channelRepository.delete(id);
    return (result.affected || 0) > 0;
  }
}
