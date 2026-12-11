import type { Ad } from "@/generated/prisma/client";

// Public locations and distances use the same ~4 km grid, never the exact point.
export const PICKUP_AREA_GRID = 0.04;
type PickupAd = Pick<Ad, "posterId" | "claimedById" | "status">;
type Point = { latitude: number | null; longitude: number | null };

export function canSeePickupDetails(ad: PickupAd, viewerId: string | null) {
  return !!viewerId && (ad.posterId === viewerId || ad.status === "CLAIMED" && ad.claimedById === viewerId);
}

export function approximatePickupPoint(point: Point) {
  if (typeof point.latitude !== "number" || typeof point.longitude !== "number" || !Number.isFinite(point.latitude) || !Number.isFinite(point.longitude) || Math.abs(point.latitude) > 90 || Math.abs(point.longitude) > 180) return null;
  const round = (value: number) => Number((Math.round(value / PICKUP_AREA_GRID) * PICKUP_AREA_GRID).toFixed(2));
  return { latitude: Math.max(-90, Math.min(90, round(point.latitude))), longitude: Math.max(-180, Math.min(180, round(point.longitude))) };
}

type Person = { id: string; name: string };
/** An explicit allowlist prevents private fields leaking through any ad response. */
export function adForViewer(ad: Ad & { poster?: Person | null; claimedBy?: Person | null }, viewerId: string | null) {
  const approximateLocation = approximatePickupPoint(ad);
  const publicAd = {
    id: ad.id, title: ad.title, description: ad.description, category: ad.category,
    subCategory: ad.subCategory, size: ad.size, photos: ad.photos, status: ad.status,
    isPaused: ad.isPaused, contentVersion: ad.contentVersion, publicArea: ad.publicArea,
    timeSlots: ad.timeSlots, fitsInElevator: ad.fitsInElevator, canHelpCarry: ad.canHelpCarry,
    price: ad.price, serviceFee: ad.serviceFee, total: ad.total,
    posterId: ad.posterId, claimedById: ad.claimedById, claimedAt: ad.claimedAt,
    claimedSlot: ad.claimedSlot, onTheWayAt: ad.onTheWayAt, createdAt: ad.createdAt, updatedAt: ad.updatedAt,
    ...(ad.poster !== undefined ? { poster: ad.poster ? { id: ad.poster.id, name: ad.poster.name } : null } : {}),
    ...(ad.claimedBy !== undefined ? { claimedBy: ad.claimedBy ? { id: ad.claimedBy.id, name: ad.claimedBy.name } : null } : {}),
    approximateLocation,
  };
  if (!canSeePickupDetails(ad, viewerId)) return { ...publicAd, pickupDetailsVisible: false as const };
  return { ...publicAd, pickupDetailsVisible: true as const, address: ad.address, latitude: ad.latitude, longitude: ad.longitude, floor: ad.floor, placement: ad.placement, doorCode: ad.doorCode };
}
