package vn.coopfood.kph;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

import vn.coopfood.kph.identity.AdminOperatorCommand;

@SpringBootApplication
public class KphApplication {

    public static void main(String[] args) {
        if (AdminOperatorCommand.requested(args)) {
            System.exit(AdminOperatorCommand.run(args));
            return;
        }
        SpringApplication.run(KphApplication.class, args);
    }
}
