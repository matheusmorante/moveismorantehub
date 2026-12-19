type ReservationResult =
  | {
      allowed: true;
      currentUltNsu: string;
      currentMaxNsu: string;
      distNsuNextAllowedSyncAt: string | null;
    }
  | {
      allowed: false;
      payload: Record<string, unknown>;
    };

export async function reserveOrReadSyncState(params: {
  supabaseClient: any;
  cleanCnpj: string;
  environment: string;
  isAccessKeyQuery: boolean;
  isRecoveryQuery: boolean;
  distNsuIntervalMs: number;
}): Promise<ReservationResult> {
  const {
    supabaseClient,
    cleanCnpj,
    environment,
    isAccessKeyQuery,
    isRecoveryQuery,
    distNsuIntervalMs,
  } = params;

  // A recuperação pontual mantém a leitura própria. Só o fluxo normal troca
  // a leitura do cursor e a reserva condicional por uma chamada curta e atômica.
  if (isAccessKeyQuery || isRecoveryQuery) {
    const { data: nsuRecord, error: nsuError } = await supabaseClient
      .from("sefaz_nsu_control")
      .select("*")
      .eq("id", "default")
      .single();

    if (nsuError && nsuError.code !== "PGRST116") {
      throw new Error("Falha ao ler controle de NSU: " + nsuError.message);
    }

    if (nsuRecord?.status === "syncing") {
      const lastSync = nsuRecord.last_sync_at ? new Date(nsuRecord.last_sync_at).getTime() : 0;
      // Se estiver sincronizando há menos de 3 minutos, evita corrida
      if (Date.now() - lastSync < 180000) {
        return {
          allowed: false,
          payload: {
            success: false,
            message: "Uma sincronização já está em andamento para este CNPJ.",
          },
        };
      }
    }

    if (nsuRecord?.status === "rate_limited") {
      const retryAt = new Date(
        new Date(nsuRecord.last_sync_at || Date.now()).getTime() + distNsuIntervalMs
      );
      if (retryAt.getTime() > Date.now()) {
        return {
          allowed: false,
          payload: {
            success: false,
            code: "SEFAZ_RATE_LIMIT",
            retryAfter: retryAt.toISOString(),
            message: "A SEFAZ exige aguardar uma hora antes de uma nova consulta.",
          },
        };
      }
    }

    return {
      allowed: true,
      currentUltNsu: nsuRecord?.last_nsu || "0",
      currentMaxNsu: nsuRecord?.max_nsu || "0",
      distNsuNextAllowedSyncAt: null,
    };
  }

  const { data: reservationRows, error: reservationError } = await supabaseClient.rpc(
    "reserve_sefaz_nsu_sync_interval",
    { p_cnpj: cleanCnpj, p_environment: environment },
  );
  if (reservationError) {
    throw new Error(`Falha ao reservar o intervalo distNSU: ${reservationError.message}`);
  }

  const reservation = Array.isArray(reservationRows) ? reservationRows[0] : reservationRows;
  if (!reservation?.allowed) {
    const nextAllowed = typeof reservation?.next_allowed_sync_at === "string"
      ? reservation.next_allowed_sync_at
      : new Date(Date.now() + distNsuIntervalMs).toISOString();

    if (reservation?.reason === "syncing") {
      return {
        allowed: false,
        payload: {
          success: false,
          message: "Uma sincronização já está em andamento para este CNPJ.",
        },
      };
    }

    if (reservation?.reason === "cooldown") {
      const diffMinutes = Math.max(1, Math.ceil((new Date(nextAllowed).getTime() - Date.now()) / 60000));
      return {
        allowed: false,
        payload: {
          success: false,
          code: "SEFAZ_COOLDOWN",
          nextAllowedSyncAt: nextAllowed,
          message: `SEFAZ consultada recentemente. Nova consulta automática permitida em aproximadamente ${diffMinutes} min.`,
        },
      };
    }

    if (reservation?.reason === "rate_limited") {
      return {
        allowed: false,
        payload: {
          success: false,
          code: "SEFAZ_RATE_LIMIT",
          retryAfter: nextAllowed,
          message: "A SEFAZ exige aguardar uma hora antes de uma nova consulta.",
        },
      };
    }

    if (reservation?.reason === "reservation_conflict" || reservation?.reason === "not_found") {
      return {
        allowed: false,
        payload: {
          success: false,
          code: "SEFAZ_COOLDOWN",
          nextAllowedSyncAt: nextAllowed,
          message: "Outra sincronização reservou o intervalo da SEFAZ; nenhuma nova consulta foi enviada.",
        },
      };
    }

    throw new Error("A reserva do intervalo distNSU retornou um estado inesperado.");
  }

  return {
    allowed: true,
    currentUltNsu: reservation.last_nsu || "0",
    currentMaxNsu: reservation.max_nsu || "0",
    distNsuNextAllowedSyncAt: reservation.next_allowed_sync_at || null,
  };
}

export async function reserveDirectAccessKeyConsult(
  supabaseClient: any,
  cleanCnpj: string,
): Promise<{ allowed: true } | { allowed: false; payload: Record<string, unknown> }> {
  const { data: reservationRows, error: reservationError } = await supabaseClient.rpc(
    "reserve_sefaz_direct_consult",
    { p_cnpj: cleanCnpj },
  );
  if (reservationError) {
    throw new Error("Não foi possível validar o intervalo mínimo da consulta direta à SEFAZ.");
  }
  const reservation = Array.isArray(reservationRows) ? reservationRows[0] : reservationRows;
  if (!reservation?.allowed) {
    const nextAllowed = typeof reservation?.next_allowed_at === "string"
      ? reservation.next_allowed_at
      : null;
    const remainingMs = nextAllowed ? new Date(nextAllowed).getTime() - Date.now() : 5 * 60 * 1000;
    const remainingMinutes = Math.max(1, Math.ceil(remainingMs / 60000));
    return {
      allowed: false,
      payload: {
        success: false,
        code: "SEFAZ_DIRECT_COOLDOWN",
        retryAfter: nextAllowed,
        nextAllowedSyncAt: nextAllowed,
        message: `O MoranteHub permite uma consulta direta por CNPJ a cada 5 minutos. Tente novamente em aproximadamente ${remainingMinutes} min.`,
      },
    };
  }
  return { allowed: true };
}
