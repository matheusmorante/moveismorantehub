-- Exemplos internos de produtos, autorizados na solicitação de 04/12/2026.
-- Fonte para o conjunto de madeira: Coletânea de Pareceres de Classificação RFB,
-- subposição 9403.60, sortido de mesa e duas cadeiras em uma única caixa.
-- A classificação de cada mercadoria depende de sua composição e apresentação.
-- Nenhuma descrição oficial, ativação, produto, tributação ou documento é alterado.
DO $$
DECLARE
  invalid_codes text;
BEGIN
  PERFORM n.code
  FROM public.ncms n
  WHERE n.code IN (
    '94016100', '94016900', '94017100', '94017900', '94018000',
    '94031000', '94032010', '94032090', '94033000', '94034000',
    '94035000', '94036000', '94037000', '94039100', '94039900',
    '94041000', '94042100', '94042900', '94049000'
  )
  FOR SHARE;

  SELECT string_agg(expected.code, ', ' ORDER BY expected.code)
    INTO invalid_codes
  FROM (VALUES
    ('94016100', '-- Estofados'),
    ('94016900', '-- Outros'),
    ('94017100', '-- Estofados'),
    ('94017900', '-- Outros'),
    ('94018000', '- Outros assentos'),
    ('94031000', '- Móveis de metal, do tipo utilizado em escritórios'),
    ('94032010', 'Do tipo utilizado em cozinhas'),
    ('94032090', 'Outros'),
    ('94033000', '- Móveis de madeira, do tipo utilizado em escritórios'),
    ('94034000', '- Móveis de madeira, do tipo utilizado em cozinhas'),
    ('94035000', '- Móveis de madeira, do tipo utilizado em quartos de dormir'),
    ('94036000', '- Outros móveis de madeira'),
    ('94037000', '- Móveis de plástico'),
    ('94039100', '-- De madeira'),
    ('94039900', '-- Outras'),
    ('94041000', '- Suportes para camas (somiês)'),
    ('94042100', '-- De borracha alveolar ou de plástico alveolar, mesmo recobertos'),
    ('94042900', '-- De outras matérias'),
    ('94049000', '- Outros')
  ) AS expected(code, official_description)
  LEFT JOIN public.ncms n ON n.code = expected.code
    AND n.official_description = expected.official_description
    AND n.active IS TRUE AND n.is_active IS TRUE
    AND (n.start_date IS NULL OR n.start_date <= current_date)
    AND (n.end_date IS NULL OR n.end_date >= current_date)
  WHERE n.code IS NULL;

  IF invalid_codes IS NOT NULL THEN
    RAISE EXCEPTION 'NCMs ausentes, alterados, desativados ou fora de vigência: %', invalid_codes;
  END IF;

  INSERT INTO public.ncm_aliases (ncm_code, term, weight, active)
  SELECT proposed.ncm_code, proposed.term, 5, true
  FROM (VALUES
    ('94016100', 'Cadeira de jantar estofada com armação de madeira'),
    ('94016900', 'Cadeira de jantar sem estofado com armação de madeira'),
    ('94017100', 'Cadeira de jantar estofada com armação de metal'),
    ('94017900', 'Cadeira de jantar sem estofado com armação de metal'),
    ('94018000', 'Cadeira de jantar de plástico'),
    ('94018000', 'Banqueta de jardim de plástico'),
    ('94031000', 'Mesa de reunião de metal para escritório'),
    ('94032010', 'Balcão de pia de aço para cozinha'),
    ('94032010', 'Armário de aço para forno de cozinha'),
    ('94032090', 'Mesa de jantar de metal com tampo de metal'),
    ('94032090', 'Aparador de metal para sala'),
    ('94033000', 'Mesa para computador de madeira para escritório'),
    ('94033000', 'Balcão de atendimento de madeira para escritório'),
    ('94034000', 'Balcão de madeira para cooktop de cozinha'),
    ('94034000', 'Armário de madeira para forno de cozinha'),
    ('94034000', 'Balcão de cozinha de madeira com tampo'),
    ('94035000', 'Cômoda de madeira para quarto de dormir'),
    ('94035000', 'Guarda-roupa de madeira para quarto de dormir'),
    ('94036000', 'Conjunto de mesa quadrada e duas cadeiras de madeira, em caixa para venda'),
    ('94036000', 'Conjunto de jantar de madeira com mesa e duas cadeiras em uma caixa'),
    ('94036000', 'Mesa de jantar em madeira maciça'),
    ('94036000', 'Mesa de jantar em MDF/MDP'),
    ('94036000', 'Armário multiuso de madeira para sala'),
    ('94037000', 'Mesa de jantar de plástico'),
    ('94037000', 'Balcão de plástico para cozinha'),
    ('94039100', 'Gaveta de madeira própria para armário'),
    ('94039900', 'Gaveta de plástico própria para armário'),
    ('94039900', 'Lateral de metal própria para armário'),
    ('94041000', 'Somiê de molas para cama de casal'),
    ('94042100', 'Colchão de espuma de poliuretano para cama de casal'),
    ('94042100', 'Colchão de látex alveolar para solteiro'),
    ('94042900', 'Colchão de molas ensacadas para cama de casal'),
    ('94049000', 'Travesseiro com enchimento de fibra sintética')
  ) AS proposed(ncm_code, term)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.ncm_aliases existing
    WHERE existing.ncm_code = proposed.ncm_code
      AND lower(btrim(existing.term)) = lower(btrim(proposed.term))
  )
  ON CONFLICT (ncm_code, term) DO NOTHING;
END;
$$;
