package vn.coopfood.kph.identity;

import java.util.UUID;

record AdminRegionResponse(UUID id, String code, String name, boolean active) {}
