package vn.coopfood.kph.identity;

import java.util.UUID;

record AdminRegionAssignmentResponse(UUID regionId, String code, String name, boolean regionActive, boolean active) {}
