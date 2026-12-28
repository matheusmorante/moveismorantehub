import { NextResponse } from 'next/server';

const PLACE_ID = 'ChIJC0aILWnp3JQRy3F4VjNjajw';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 horas
const REVALIDATE_SECONDS = 21_600;
const CACHE_CONTROL_HEADER = `public, s-maxage=${REVALIDATE_SECONDS}, stale-while-revalidate=86400`;

export const revalidate = 21600;

interface CachedReviewsPayload {
  reviews: Array<{
    author_name: string;
    profile_photo_url: string;
    rating: number;
    relative_time_description: string;
    text: string;
  }>;
  rating: number | undefined;
  user_ratings_total: number | undefined;
}

let cachedReviews: { data: CachedReviewsPayload; expiresAt: number } | null = null;
let inFlightReviews: Promise<CachedReviewsPayload> | null = null;

async function fetchGoogleReviews(apiKey: string): Promise<CachedReviewsPayload> {
  const url = `https://places.googleapis.com/v1/places/${PLACE_ID}?languageCode=pt-BR`;
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': 'reviews,rating,userRatingCount',
    },
    next: { revalidate: REVALIDATE_SECONDS },
  });

  const data = await response.json();
  if (!response.ok || data.error) {
    const status = data?.error?.status || String(response.status);
    const message = data?.error?.message || 'Erro ao buscar avaliações do Google.';
    const error = new Error(message) as Error & { apiStatus?: string; httpStatus?: number };
    error.apiStatus = status;
    error.httpStatus = response.status >= 400 ? response.status : 400;
    throw error;
  }

  return {
    reviews: (data.reviews || []).map((review: any) => ({
      author_name: review.authorAttribution?.displayName || 'Cliente',
      profile_photo_url: review.authorAttribution?.photoUri || '',
      rating: review.rating,
      relative_time_description: review.relativePublishTimeDescription,
      text: review.text?.text || '',
    })),
    rating: data.rating,
    user_ratings_total: data.userRatingCount,
  };
}

export async function GET() {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

  if (!apiKey) {
    return NextResponse.json(
      { isFallback: true, message: 'Chave do Google Maps não configurada' },
      { status: 200 }
    );
  }

  if (cachedReviews && Date.now() < cachedReviews.expiresAt) {
    return NextResponse.json(cachedReviews.data, {
      headers: { 'Cache-Control': CACHE_CONTROL_HEADER },
    });
  }

  try {
    if (!inFlightReviews) {
      inFlightReviews = fetchGoogleReviews(apiKey).finally(() => {
        inFlightReviews = null;
      });
    }
    const payload = await inFlightReviews;
    cachedReviews = { data: payload, expiresAt: Date.now() + CACHE_TTL_MS };

    return NextResponse.json(payload, {
      headers: { 'Cache-Control': CACHE_CONTROL_HEADER },
    });
  } catch (error: any) {
    if (cachedReviews) {
      return NextResponse.json(cachedReviews.data, {
        headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=86400' },
      });
    }
    console.error('Google Places API (New) Error:', error?.apiStatus || error?.message);
    return NextResponse.json(
      {
        error: error?.apiStatus || 'Internal Server Error',
        message: error?.message || 'Erro ao buscar avaliações.',
      },
      { status: error?.httpStatus || 500 }
    );
  }
}
