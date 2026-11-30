ALTER TABLE user_roles
    DROP CONSTRAINT user_roles_role_check,
    ADD CONSTRAINT user_roles_role_check
        CHECK (role IN ('CATALOG_ADMIN', 'CHAIN_ADMIN', 'STORE_ADMIN'));
