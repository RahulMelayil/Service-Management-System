import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import { CatalogService } from './catalog.service.js';
import {
  AdjustStockDto,
  CreateProductDto,
  CreateSparePartDto,
  UpdateProductDto,
  UpdateSparePartDto,
} from './dto/catalog.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { PageQuery } from '../common/pagination.js';
import type { AuthUser } from '../common/types.js';
import { RequireModule } from '../access/require-module.js';

class ListSparesQuery extends PageQuery {
  @IsOptional() @IsString() search?: string;
  @IsOptional() @IsString() lowStock?: string; // "true"
}

@Controller()
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('products')
  listProducts(@Query('search') search?: string) {
    return this.catalog.listProducts(search);
  }

  @Post('products')
  @Roles('SALES', 'SERVICE_HEAD')
  createProduct(@Body() dto: CreateProductDto) {
    return this.catalog.createProduct(dto);
  }

  @Patch('products/:id')
  @Roles('SALES', 'SERVICE_HEAD')
  updateProduct(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProductDto) {
    return this.catalog.updateProduct(id, dto);
  }

  @Get('spare-parts')
  @Roles('SERVICE_HEAD', 'ENGINEER', 'SALES')
  listSpares(@Query() q: ListSparesQuery) {
    return this.catalog.listSpares({ ...q, lowStock: q.lowStock === 'true' });
  }

  @Post('spare-parts')
  @RequireModule('spares')
  createSpare(@Body() dto: CreateSparePartDto, @CurrentUser() user: AuthUser) {
    return this.catalog.createSpare(dto, user);
  }

  @Patch('spare-parts/:id')
  @RequireModule('spares')
  updateSpare(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSparePartDto) {
    return this.catalog.updateSpare(id, dto);
  }

  @Post('spare-parts/:id/adjust-stock')
  @RequireModule('spares')
  @HttpCode(200)
  adjustStock(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AdjustStockDto, @CurrentUser() user: AuthUser) {
    return this.catalog.adjustStock(id, dto, user);
  }

  @Get('spare-parts/:id/movements')
  @RequireModule('spares')
  movements(@Param('id', ParseUUIDPipe) id: string, @Query() q: PageQuery) {
    return this.catalog.movements(id, q);
  }
}
