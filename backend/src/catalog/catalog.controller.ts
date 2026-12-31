import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { CatalogService } from './catalog.service.js';
import {
  CreateProductDto,
  UpdateProductDto,
} from './dto/catalog.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';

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
}
