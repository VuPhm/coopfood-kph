package vn.coopfood.kph.identity;

import java.util.UUID;

record AdminStoreResponse(UUID id, String code, String name, boolean active, AdminRegionResponse region) {}
