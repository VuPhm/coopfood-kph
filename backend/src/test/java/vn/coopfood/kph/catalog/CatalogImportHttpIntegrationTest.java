package vn.coopfood.kph.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import org.jooq.DSLContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Testcontainers
@SpringBootTest
class CatalogImportHttpIntegrationTest {

    private static final UUID CATALOG_ID = UUID.fromString("10000000-0000-4000-8000-000000000001");
    private static final UUID CHAIN_ID = UUID.fromString("10000000-0000-4000-8000-000000000002");

    @Container
    @ServiceConnection
    @SuppressWarnings({"deprecation", "resource"})
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>(
            DockerImageName.parse("postgres:17-alpine"))
            .withDatabaseName("coopfood_kph_catalog_import_test")
            .withUsername("kph_test")
            .withPassword("kph_test");

    private MockMvc mockMvc;

    @Autowired
    private CatalogService catalogService;

    @Autowired
    private WebApplicationContext applicationContext;

    @Autowired
    private DSLContext database;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private ObjectMapper objectMapper;

    @BeforeEach
    void seed() {
        mockMvc = MockMvcBuilders.webAppContextSetup(applicationContext).apply(springSecurity()).build();
        database.execute("TRUNCATE TABLE app_users, regions, stores, catalog_import_batches CASCADE");
        Timestamp now = Timestamp.from(Instant.parse("2026-09-21T02:00:00Z"));
        insertUser(CATALOG_ID, "catalog.admin", "Quản trị catalog", now);
        insertUser(CHAIN_ID, "chain.admin", "Quản trị chuỗi", now);
        database.execute("INSERT INTO user_roles (user_id, role) VALUES (?, 'CATALOG_ADMIN')", CATALOG_ID);
        database.execute("INSERT INTO user_roles (user_id, role) VALUES (?, 'CHAIN_ADMIN')", CHAIN_ID);
    }

    @Test
    void validatesLeadingZerosListsDetailAuditsAndReplaysExactBytes() throws Exception {
        Login login = login("catalog.admin");
        byte[] csv = ("\uFEFFNCC,Tên NCC,UPC,SKU,Tên sản phẩm\r\n"
                + "0007,\"NCC Demo, miền Nam\",0890123456789,SKU-000042,Sản phẩm thử nghiệm 01\r\n"
                + "0007,\"NCC Demo, miền Nam\",000123456789012,SKU-000042,Sản phẩm thử nghiệm 01\r\n")
                .getBytes(StandardCharsets.UTF_8);

        MvcResult created = upload(login, csv, "catalog-valid.csv").andExpect(status().isCreated()).andReturn();
        JsonNode body = objectMapper.readTree(created.getResponse().getContentAsByteArray());
        String batchId = body.path("batch").path("id").asText();
        assertThat(body.path("replayed").asBoolean()).isFalse();
        assertThat(body.path("batch").path("status").asText()).isEqualTo("VALIDATED");
        assertThat(body.path("batch").path("rowCount").asInt()).isEqualTo(2);
        assertThat(body.path("batch").path("createdBy").path("id").asText()).isEqualTo(CATALOG_ID.toString());

        JsonNode detail = json(mockMvc.perform(get("/api/v1/admin/catalog/imports/{id}", batchId)
                .session(login.session())).andExpect(status().isOk()).andReturn());
        assertThat(detail.path("rows")).hasSize(2);
        assertThat(detail.path("rows").get(0).path("normalized").path("supplierCode").asText()).isEqualTo("0007");
        assertThat(detail.path("rows").get(1).path("normalized").path("barcode").asText())
                .isEqualTo("000123456789012");

        JsonNode replay = json(upload(login, csv, "renamed.csv").andExpect(status().isOk()).andReturn());
        assertThat(replay.path("replayed").asBoolean()).isTrue();
        assertThat(replay.path("batch").path("id").asText()).isEqualTo(batchId);
        assertThat(database.fetchValue("SELECT count(*) FROM catalog_import_batches")).isEqualTo(1L);
        assertThat(database.fetchValue("SELECT count(*) FROM catalog_import_rows")).isEqualTo(2L);
        assertThat(database.fetchValue("SELECT count(*) FROM catalog_versions")).isEqualTo(0L);
        assertThat(database.fetchValue("SELECT count(*) FROM audit_events WHERE action = 'CATALOG_IMPORT_VALIDATED'"))
                .isEqualTo(1L);
    }

    @Test
    void persistsRowErrorsWithoutPublishingAndRejectsMalformedFileBeforeBatch() throws Exception {
        Login login = login("catalog.admin");
        byte[] conflict = ("NCC,Tên NCC,UPC,SKU,Tên sản phẩm\n"
                + "0007,NCC Demo,0890123456789,SKU-000042,Sản phẩm 01\n"
                + "0008,NCC Khác,0890123456789,SKU-000099,Sản phẩm 02\n")
                .getBytes(StandardCharsets.UTF_8);

        JsonNode rejected = json(upload(login, conflict, "conflict.csv")
                .andExpect(status().isCreated()).andReturn());
        assertThat(rejected.path("batch").path("status").asText()).isEqualTo("REJECTED");
        assertThat(rejected.path("batch").path("errorRowCount").asInt()).isEqualTo(2);
        UUID batchId = UUID.fromString(rejected.path("batch").path("id").asText());
        JsonNode detail = json(mockMvc.perform(get("/api/v1/admin/catalog/imports/{id}", batchId)
                .session(login.session())).andExpect(status().isOk()).andReturn());
        assertThat(detail.path("rows")).allSatisfy(row -> assertThat(row.path("validationMessages").toString())
                .contains("DUPLICATE_BARCODE"));
        assertThat(database.fetchValue("SELECT count(*) FROM catalog_versions")).isEqualTo(0L);
        assertThat(database.fetchValue("SELECT count(*) FROM audit_events WHERE action = 'CATALOG_IMPORT_REJECTED'"))
                .isEqualTo(1L);

        MvcResult malformed = upload(login, "NCC,UPC\n0007,00123\n".getBytes(StandardCharsets.UTF_8), "bad.csv")
                .andExpect(status().isUnprocessableEntity()).andReturn();
        assertThat(json(malformed).path("code").asText()).isEqualTo("CATALOG_HEADER_INVALID");
        assertThat(database.fetchValue("SELECT count(*) FROM catalog_import_batches")).isEqualTo(1L);
    }

    @Test
    void requiresCatalogRoleAndCsrfAndRechecksRevocationOnNextRequest() throws Exception {
        Login catalog = login("catalog.admin");
        Login chain = login("chain.admin");
        byte[] csv = validCsv();

        mockMvc.perform(multipart("/api/v1/admin/catalog/imports")
                        .file(file(csv, "valid.csv")).session(catalog.session()))
                .andExpect(status().isForbidden());
        upload(chain, csv, "valid.csv").andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/admin/catalog/imports").session(chain.session()))
                .andExpect(status().isForbidden());

        upload(catalog, csv, "valid.csv").andExpect(status().isCreated());
        database.execute("DELETE FROM user_roles WHERE user_id = ? AND role = 'CATALOG_ADMIN'", CATALOG_ID);
        mockMvc.perform(get("/api/v1/admin/catalog/imports").session(catalog.session()))
                .andExpect(status().isForbidden());
        assertThat(database.fetchValue("SELECT count(*) FROM catalog_import_batches")).isEqualTo(1L);
    }

    @Test
    void publishesOnlyExplicitPrimarySuppliersAndRetriesRetiredBatchesWithoutSwitchingCurrent() throws Exception {
        Login editor = login("catalog.admin");
        String first = stage(editor, """
                0007,NCC thứ nhất,000001,000042,Hàng cùng SKU
                0008,NCC thứ hai,000002,000042,Hàng cùng SKU
                """);
        JsonNode preview = preview(editor, first);
        assertThat(preview.path("currentVersionId").isNull()).isTrue();
        assertThat(preview.path("skuCount").asInt()).isEqualTo(1);
        assertThat(preview.path("barcodeCount").asInt()).isEqualTo(2);
        assertThat(preview.path("choices").get(0).path("skuCode").asText()).isEqualTo("000042");
        assertThat(preview.path("choices").get(0).path("suppliers")).hasSize(2);

        publish(editor, first, null, "[]").andExpect(status().isUnprocessableEntity());
        assertThat(database.fetchValue("SELECT count(*) FROM catalog_versions")).isEqualTo(0L);
        String selected = "[{\"skuCode\":\"000042\",\"supplierCode\":\"0008\"}]";
        JsonNode published = json(publish(editor, first, null, selected)
                .andExpect(status().isCreated()).andReturn());
        String version = published.path("catalogVersionId").asText();
        assertThat(published.path("replayed").asBoolean()).isFalse();
        assertThat(catalogService.resolveCurrent("000001").orElseThrow().supplierCode()).isEqualTo("0008");
        assertThat(catalogService.resolveCurrent("000002").orElseThrow().skuCode()).isEqualTo("000042");

        String second = stage(editor, "0009,NCC mới,000001,000042,Tên hàng mới\n");
        assertThat(preview(editor, second).path("removedBarcodeCount").asInt()).isEqualTo(1);
        publish(editor, second, null, "[]").andExpect(status().isConflict());
        publish(editor, second, version, "[]").andExpect(status().isCreated());
        assertThat(catalogService.resolveCurrent("000002")).isEmpty();
        assertThat(catalogService.resolveCurrent("000001").orElseThrow().productName()).isEqualTo("Tên hàng mới");
        assertThat(database.fetchValue("SELECT product_name FROM products WHERE catalog_version_id = ?", UUID.fromString(version)))
                .isEqualTo("Hàng cùng SKU");

        JsonNode replay = json(publish(editor, first, null, selected).andExpect(status().isOk()).andReturn());
        assertThat(replay.path("replayed").asBoolean()).isTrue();
        assertThat(replay.path("catalogVersionId").asText()).isEqualTo(version);
        publish(editor, first, null, selected.replace("0008", "0007")).andExpect(status().isConflict());
        assertThat(catalogService.resolveCurrent("000001").orElseThrow().supplierCode()).isEqualTo("0009");
        assertThat(database.fetchValue("SELECT count(*) FROM audit_events WHERE action = 'CATALOG_IMPORT_PUBLISHED'"))
                .isEqualTo(2L);
    }

    @Test
    void serializesSimultaneousPublicationFromAnEmptyCatalog() throws Exception {
        Login firstEditor = login("catalog.admin");
        Login secondEditor = login("catalog.admin");
        String first = stage(firstEditor, "0007,NCC mẫu,000001,000042,Hàng thứ nhất\n");
        String second = stage(secondEditor, "0007,NCC mẫu,000002,000043,Hàng thứ hai\n");

        CyclicBarrier ready = new CyclicBarrier(2);
        try (var requests = Executors.newVirtualThreadPerTaskExecutor()) {
            var firstPublish = requests.submit(() -> {
                ready.await(5, TimeUnit.SECONDS);
                return publish(firstEditor, first, null, "[]").andReturn().getResponse().getStatus();
            });
            var secondPublish = requests.submit(() -> {
                ready.await(5, TimeUnit.SECONDS);
                return publish(secondEditor, second, null, "[]").andReturn().getResponse().getStatus();
            });
            assertThat(List.of(firstPublish.get(15, TimeUnit.SECONDS), secondPublish.get(15, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(201, 409);
        }

        assertThat(database.fetchValue("SELECT count(*) FROM catalog_versions WHERE is_current")).isEqualTo(1L);
        assertThat(database.fetchValue("SELECT count(*) FROM audit_events WHERE action = 'CATALOG_IMPORT_PUBLISHED'"))
                .isEqualTo(1L);
    }

    @Test
    void publishRechecksCatalogRoleAndRequiresCsrf() throws Exception {
        Login editor = login("catalog.admin");
        Login chain = login("chain.admin");
        String batch = stage(editor, "0007,NCC mẫu,000001,000042,Tên hàng\n");
        mockMvc.perform(get("/api/v1/admin/catalog/imports/{id}/publish-preview", batch).session(chain.session()))
                .andExpect(status().isForbidden());
        publish(chain, batch, null, "[]").andExpect(status().isForbidden());
        mockMvc.perform(post("/api/v1/admin/catalog/imports/{id}/publish", batch).session(editor.session())
                .contentType(MediaType.APPLICATION_JSON).content(publicationBody(null, "[]")))
                .andExpect(status().isForbidden());
        database.execute("DELETE FROM user_roles WHERE user_id = ? AND role = 'CATALOG_ADMIN'", CATALOG_ID);
        publish(editor, batch, null, "[]").andExpect(status().isForbidden());
        assertThat(database.fetchValue("SELECT count(*) FROM catalog_versions")).isEqualTo(0L);
    }

    private String stage(Login login, String rows) throws Exception {
        byte[] csv = ("NCC,Tên NCC,UPC,SKU,Tên sản phẩm\n" + rows).getBytes(StandardCharsets.UTF_8);
        return json(upload(login, csv, "catalog-publish.csv").andExpect(status().isCreated()).andReturn())
                .path("batch").path("id").asText();
    }

    private JsonNode preview(Login login, String batch) throws Exception {
        return json(mockMvc.perform(get("/api/v1/admin/catalog/imports/{id}/publish-preview", batch)
                .session(login.session())).andExpect(status().isOk()).andReturn());
    }

    private org.springframework.test.web.servlet.ResultActions publish(Login login, String batch,
            String version, String choices) throws Exception {
        return mockMvc.perform(post("/api/v1/admin/catalog/imports/{id}/publish", batch)
                .session(login.session()).header("X-CSRF-TOKEN", login.csrfToken())
                .contentType(MediaType.APPLICATION_JSON).content(publicationBody(version, choices)));
    }

    private String publicationBody(String version, String choices) {
        return """
                {"expectedCurrentVersionId":%s,"primarySuppliers":%s,"reason":"Fixture publication"}
                """.formatted(objectMapper.writeValueAsString(version), choices);
    }

    private org.springframework.test.web.servlet.ResultActions upload(
            Login login, byte[] bytes, String filename) throws Exception {
        return mockMvc.perform(multipart("/api/v1/admin/catalog/imports")
                .file(file(bytes, filename))
                .session(login.session())
                .header("X-CSRF-TOKEN", login.csrfToken()));
    }

    private MockMultipartFile file(byte[] bytes, String filename) {
        return new MockMultipartFile("file", filename, "text/csv", bytes);
    }

    private byte[] validCsv() {
        return ("NCC,Tên NCC,UPC,SKU,Tên sản phẩm\n"
                + "0007,NCC Demo,0890123456789,SKU-000042,Sản phẩm thử nghiệm\n")
                .getBytes(StandardCharsets.UTF_8);
    }

    private Login login(String username) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + username + "\",\"password\":\"correct-password\"}"))
                .andExpect(status().isOk()).andReturn();
        JsonNode body = json(result);
        return new Login((MockHttpSession) result.getRequest().getSession(false), body.path("csrfToken").asText());
    }

    private JsonNode json(MvcResult result) throws Exception {
        return objectMapper.readTree(result.getResponse().getContentAsByteArray());
    }

    private void insertUser(UUID id, String username, String displayName, Timestamp now) {
        database.execute("""
                INSERT INTO app_users (id, username, password_hash, display_name, active, created_at, updated_at)
                VALUES (?, ?, ?, ?, TRUE, ?, ?)
                """, id, username, passwordEncoder.encode("correct-password"), displayName, now, now);
    }

    private record Login(MockHttpSession session, String csrfToken) {
    }
}
