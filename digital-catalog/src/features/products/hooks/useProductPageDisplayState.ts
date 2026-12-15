'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { getTechnicalFieldDisplayName } from '../../../../../shared-utils/productTechnicalFieldScope';
import { isProductMeasureCharacteristic } from '../../../../../shared-utils/productAiAttributeTypes';

export type TechnicalSpecification = { name: string; slug: string };

const normalizeTechnicalFieldName = (name: string) =>
  String(name || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR');

const formatCharacteristicValue = (value: unknown, unit?: string): string => {
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
  if (typeof value === 'string') {
    const normalized = value.trim().toLocaleLowerCase('pt-BR');
    if (normalized === 'true') return 'Sim';
    if (normalized === 'false') return 'Não';
  }

  const formatted = String(value);
  const isNumeric = typeof value === 'number'
    ? Number.isFinite(value)
    : typeof value === 'string' &&
      /^[+-]?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:[.,]\d+)?$/.test(value.trim());

  return unit && isNumeric ? `${formatted} ${unit}` : formatted;
};

const getCharacteristicUnit = (name: string, units: unknown): string | undefined => {
  if (units && typeof units === 'object' && !Array.isArray(units)) {
    const normalizedName = normalizeTechnicalFieldName(name);
    const entry = Object.entries(units).find(
      ([key]) => normalizeTechnicalFieldName(key) === normalizedName
    );
    if (typeof entry?.[1] === 'string' && entry[1].trim()) return entry[1].trim();
  }

  if (isProductMeasureCharacteristic(name)) return 'cm';
  if (/^peso(?: suportado(?: por (?:prateleiras?|cadeiras?))?)?$/i.test(name.trim())) return 'kg';
  return undefined;
};

const normalizeDiningSetChairCountValue = (
  values: Record<string, unknown>,
  isDiningSet: boolean
): Record<string, unknown> => {
  if (!isDiningSet) return values;

  const normalized = { ...values };
  const chairCountKey = Object.keys(normalized).find(
    (key) => normalizeTechnicalFieldName(key) === 'quantidade de cadeiras'
  ) || 'Quantidade de cadeiras';
  const legacyKeys = Object.keys(normalized).filter(
    (key) => normalizeTechnicalFieldName(key) === 'quantidade de lugares'
  );

  for (const legacyKey of legacyKeys) {
    const chairCountValue = normalized[chairCountKey];
    if (
      chairCountValue === undefined ||
      chairCountValue === null ||
      String(chairCountValue).trim() === ''
    ) {
      normalized[chairCountKey] = normalized[legacyKey];
    }
    delete normalized[legacyKey];
  }

  return normalized;
};

interface UseProductPageDisplayStateOptions {
  product: any;
  technicalSpecifications?: TechnicalSpecification[];
}

/**
 * Hook de domínio responsável pelo estado de apresentação do produto e cálculo
 * de sobrescritas dinâmicas das variações (título, preço, dimensões, imagens e especificações).
 */
export function useProductPageDisplayState({
  product,
  technicalSpecifications = [],
}: UseProductPageDisplayStateOptions) {
  const searchParams = useSearchParams();
  const [selectedAttributes, setSelectedAttributes] = useState<Record<string, string>>({});
  const [activeImage, setActiveImage] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const activeVarId = searchParams?.get('var') || null;
  const activeVariation = product?.variations?.find(
    (v: any) => v.id === activeVarId && v.status !== 'hidden'
  );

  // Dynamic overrides de variação vs produto pai
  const isParentName = activeVariation ? activeVariation.use_parent_name !== false : true;
  const displayTitle =
    activeVariation && !isParentName && activeVariation.name ? activeVariation.name : product?.name || '';

  const displayPromotion = activeVariation?.promotion || product?.promotion || null;

  const isParentPrice = activeVariation ? activeVariation.use_parent_price !== false : true;
  const displayPrice =
    activeVariation && !isParentPrice && activeVariation.price
      ? parseFloat(activeVariation.price)
      : product?.price;

  const isParentPromo = activeVariation ? activeVariation.use_parent_promo_price !== false : true;
  const parentPromoPrice = Number(product?.promo_price) > 0 ? Number(product.promo_price) : null;
  const variationPromoPrice =
    Number(activeVariation?.promo_price) > 0 ? Number(activeVariation.promo_price) : null;
  const regularPromoPrice =
    activeVariation && !isParentPromo
      ? variationPromoPrice ?? parentPromoPrice
      : parentPromoPrice ?? variationPromoPrice;
  const displayPromoPrice =
    regularPromoPrice !== null && regularPromoPrice < Number(displayPrice)
      ? regularPromoPrice
      : null;

  const isParentDesc = activeVariation ? activeVariation.use_parent_description !== false : true;
  const rawDescription =
    activeVariation && !isParentDesc && activeVariation.description
      ? activeVariation.description
      : product?.description;
  const displayDescription = rawDescription ? rawDescription.replace(/<br\s*\/?>/gi, '\n') : '';

  const isParentDims = activeVariation ? activeVariation.use_parent_dimensions !== false : true;
  const displayWidth =
    activeVariation && !isParentDims && activeVariation.width
      ? activeVariation.width
      : product?.width;
  const displayDepth =
    activeVariation && !isParentDims && activeVariation.depth
      ? activeVariation.depth
      : product?.depth;
  const displayHeight =
    activeVariation && !isParentDims && activeVariation.height
      ? activeVariation.height
      : product?.height;

  // Extração de espessura (seja de atributos técnicos, variações ou campos diretos)
  const extractThickness = useCallback((source: any) => {
    if (!source) return null;
    if (source.thickness) return source.thickness;
    const tValues =
      source.technical_specs?.technicalValues ||
      source.technicalValues ||
      source.technical_specs;
    if (tValues && typeof tValues === 'object') {
      for (const [key, val] of Object.entries(tValues)) {
        const lower = key.toLowerCase().trim();
        if (
          lower === 'espessura do colchão' ||
          lower === 'espessura do colchao' ||
          lower === 'espessura'
        ) {
          if (val !== null && val !== undefined && val !== '') return val;
        }
      }
    }
    if (source.attributes && typeof source.attributes === 'object') {
      for (const [key, val] of Object.entries(source.attributes)) {
        const lower = key.toLowerCase().trim();
        if (
          lower === 'espessura do colchão' ||
          lower === 'espessura do colchao' ||
          lower === 'espessura'
        ) {
          if (val !== null && val !== undefined && val !== '') return val;
        }
      }
    }
    return null;
  }, []);

  const varThickness = extractThickness(activeVariation);
  const prodThickness = extractThickness(product);
  const rawThickness =
    activeVariation && !isParentDims && varThickness ? varThickness : prodThickness;
  const displayThickness = rawThickness
    ? String(rawThickness).replace(/\s*cm$/i, '').trim()
    : null;

  // Imagens da variação ou do produto principal
  const varImages = useMemo(() => {
    return activeVariation?.image_url ? activeVariation.image_url.split(',').filter(Boolean) : [];
  }, [activeVariation?.image_url]);

  const displayImages = useMemo(() => {
    return varImages.length > 0 ? varImages : product?.images || [];
  }, [varImages, product?.images]);

  const totalImages = displayImages.length;

  const isDiningSet = product?.has_chair_count_category === true;
  const productTechnicalValues = normalizeDiningSetChairCountValue(
    readTechnicalValues(product),
    isDiningSet
  );
  const activeVariationTechnicalValues = normalizeDiningSetChairCountValue(
    readTechnicalValues(activeVariation),
    isDiningSet
  );
  const effectiveTechnicalValues = {
    ...productTechnicalValues,
    ...activeVariationTechnicalValues,
  };
  const isCharacteristicVisible = (_name: string): boolean => true;

  // Sincroniza imagem ativa quando muda a variação ativa ou imagens
  useEffect(() => {
    if (displayImages.length > 0) {
      setActiveImage(displayImages[0]);
      setActiveIndex(0);
    }
  }, [activeVarId, product?.id, displayImages[0]]);

  // Sincroniza atributos selecionados com a variação
  useEffect(() => {
    if (activeVariation) {
      setSelectedAttributes(activeVariation.attributes || {});
    } else if (product?.variations?.[0]) {
      setSelectedAttributes(product.variations[0].attributes || {});
    }
  }, [activeVariation, product]);

  // Atributos possíveis para filtros
  const allAttributes = useMemo(() => {
    const attrs: Record<string, Set<string>> = {};
    product?.variations?.forEach((v: any) => {
      if (v.status === 'hidden') return;
      Object.entries(v.attributes || {}).forEach(([key, val]) => {
        if (!attrs[key]) attrs[key] = new Set();
        attrs[key].add(val as string);
      });
    });
    const result: Record<string, string[]> = {};
    Object.entries(attrs).forEach(([key, set]) => {
      result[key] = Array.from(set);
    });
    return result;
  }, [product]);

  // Medidas dinâmicas para a tabela de especificações
  const specsMap = product ? { ...product.technical_specs } : {};
  if (displayWidth) specsMap.largura = displayWidth;
  if (displayDepth) {
    if ((product as any)?.depth_use_length) {
      specsMap.comprimento = displayDepth;
    } else {
      specsMap.profundidade = displayDepth;
    }
  }
  if (displayHeight) specsMap.altura = displayHeight;
  if (displayThickness) specsMap.espessura = displayThickness;

  const technicalSpecs = useMemo(() => {
    if (technicalSpecifications && technicalSpecifications.length > 0 && specsMap) {
      return technicalSpecifications
        .map((specification) => [
          getTechnicalFieldDisplayName(specification.name),
          specsMap[specification.slug],
        ])
        .filter(([name, value]) =>
          value !== undefined && value !== null && value !== '' && isCharacteristicVisible(String(name))
        )
        .map(([name, value]) => [
          String(name),
          formatCharacteristicValue(value, getCharacteristicUnit(String(name), product?.characteristic_units)),
        ]);
    }

    const DIMENSION_KEYS = new Set([
      'altura',
      'altura total',
      'largura',
      'largura total',
      'profundidade',
      'profundidade total',
      'comprimento',
      'comprimento total',
      'espessura',
      'espessura do colchão',
      'espessura do colchao',
    ]);

    const tValues = effectiveTechnicalValues;

    if (tValues && typeof tValues === 'object') {
      return Object.entries(tValues)
        .filter(([key, val]) => {
          if (val === undefined || val === null || val === '') return false;
          if (!isCharacteristicVisible(key)) return false;
          if (DIMENSION_KEYS.has(key.toLowerCase().trim())) return false;
          if (
            ['draftproduct', 'variationdetails', 'testartifact', 'is_test', 'istest'].includes(
              key.toLowerCase().trim()
            )
          ) {
            return false;
          }
          return true;
        })
        .map(([key, val]) => [
          getTechnicalFieldDisplayName(key),
          formatCharacteristicValue(val, getCharacteristicUnit(key, product?.characteristic_units)),
        ]);
    }

    return [];
  }, [technicalSpecifications, specsMap, effectiveTechnicalValues, isCharacteristicVisible, activeVariation, product]);

  return {
    activeVarId,
    activeVariation,
    displayTitle,
    displayPrice,
    displayPromoPrice,
    displayPromotion,
    displayDescription,
    displayWidth,
    displayDepth,
    displayHeight,
    displayThickness,
    displayImages,
    totalImages,
    activeImage,
    activeIndex,
    setActiveImage,
    setActiveIndex,
    selectedAttributes,
    setSelectedAttributes,
    allAttributes,
    technicalSpecs,
  };
}

const readTechnicalValues = (source: any): Record<string, unknown> => {
  if (!source || typeof source !== 'object') return {};
  const values = source.technical_specs?.technicalValues || source.technicalValues || {};
  return values && typeof values === 'object' && !Array.isArray(values) ? values : {};
};
