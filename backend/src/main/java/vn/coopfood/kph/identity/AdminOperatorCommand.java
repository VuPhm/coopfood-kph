package vn.coopfood.kph.identity;

import java.io.BufferedReader;
import java.io.Console;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.Arrays;

import org.jooq.SQLDialect;
import org.jooq.conf.Settings;
import org.jooq.impl.DSL;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

/** Local, non-web entry for first-admin setup and emergency recovery. */
public final class AdminOperatorCommand {
    private AdminOperatorCommand() {}

    public static boolean requested(String[] args) {
        return args.length > 0 && args[0].startsWith("admin-");
    }

    public static int run(String[] args) {
        if (args.length != 1 || !(args[0].equals("admin-bootstrap") || args[0].equals("admin-recover"))) {
            System.err.println("Use admin-bootstrap or admin-recover with input from TTY or stdin.");
            return 2;
        }

        String databaseUrl = System.getenv("KPH_DATABASE_URL");
        String databaseUser = System.getenv("KPH_DATABASE_USERNAME");
        String databasePassword = System.getenv("KPH_DATABASE_PASSWORD");
        if (databaseUrl == null || !databaseUrl.startsWith("jdbc:postgresql:")
                || databaseUser == null || databaseUser.isBlank() || databasePassword == null) {
            System.err.println("Set KPH_DATABASE_URL, KPH_DATABASE_USERNAME and KPH_DATABASE_PASSWORD for the migrated database.");
            return 2;
        }

        boolean bootstrap = args[0].equals("admin-bootstrap");
        try {
            Console console = System.console();
            BufferedReader input = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
            String username = readLine(console, input, "Username: ");
            String displayName = bootstrap ? readLine(console, input, "Display name: ") : null;
            String password = readPassword(console, input);
            if (username == null || (bootstrap && displayName == null) || password == null) {
                System.err.println("Operator input is incomplete.");
                return 2;
            }

            var dataSource = new DriverManagerDataSource(databaseUrl, databaseUser, databasePassword);
            var database = DSL.using(dataSource, SQLDialect.POSTGRES, new Settings().withExecuteLogging(false));
            var service = new AdminOperatorService(database, new PasswordPolicy(), IdentityPasswordEncoder.create(),
                    Clock.systemUTC());
            if (bootstrap) {
                service.bootstrap(username, displayName, password);
                System.out.println("ADMIN_BOOTSTRAPPED");
            } else {
                service.recover(username, password);
                System.out.println("ADMIN_RECOVERED");
            }
            return 0;
        } catch (IdentityAdminException denied) {
            System.err.println(denied.code() + ": " + denied.getMessage());
            return 1;
        } catch (IdentityProblemException denied) {
            System.err.println(denied.code() + ": " + denied.getMessage());
            return 1;
        } catch (IOException failure) {
            System.err.println("Could not read operator input.");
            return 2;
        } catch (RuntimeException failure) {
            // Driver exceptions can contain connection or query details.
            System.err.println("Admin operation failed. Check the database connection and schema migrations.");
            return 1;
        }
    }

    private static String readLine(Console console, BufferedReader input, String prompt) throws IOException {
        return console == null ? input.readLine() : console.readLine("%s", prompt);
    }

    private static String readPassword(Console console, BufferedReader input) throws IOException {
        if (console == null) return input.readLine();
        char[] typed = console.readPassword("Temporary password: ");
        if (typed == null) return null;
        try {
            return new String(typed);
        } finally {
            Arrays.fill(typed, '\0');
        }
    }
}
