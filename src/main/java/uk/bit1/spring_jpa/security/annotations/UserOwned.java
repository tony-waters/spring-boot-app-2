package uk.bit1.spring_jpa.security.annotations;

import org.springframework.security.access.prepost.*;

import java.lang.annotation.*;

@Target({ElementType.METHOD, ElementType.TYPE})
@Retention(RetentionPolicy.RUNTIME)
@PreAuthorize("hasRole('ADMIN') and hasAuthority('audit:read')")
public @interface UserOwned {}
