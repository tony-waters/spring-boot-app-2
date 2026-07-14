package uk.bit1.spring_jpa.web.customer;

import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.*;
import org.springframework.boot.test.context.*;
import org.springframework.security.access.*;
import org.springframework.security.test.context.support.*;
import org.springframework.test.context.bean.override.mockito.*;
import uk.bit1.spring_jpa.application.customer.*;
import uk.bit1.spring_jpa.application.customer.command.*;
import uk.bit1.spring_jpa.domain.customer.*;

import java.util.*;

import static org.assertj.core.api.AssertionsForClassTypes.assertThatThrownBy;
import static org.mockito.BDDMockito.given;

@SpringBootTest
class CustomerCommandServiceSecurityTest {

    @Autowired
    private CustomerCommandService customerCommandService;

    @MockitoBean
    private CustomerRepository customerRepository;

    @Test
    @WithMockUser(roles = "USER")
    void user_cannot_raise_ticket() {
        RaiseTicketCommand command =
                new RaiseTicketCommand(1L, "This is a valid ticket");

        assertThatThrownBy(() -> customerCommandService.raiseTicket(command))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    @WithAnonymousUser
    void unauthenticated_user_cannot_raise_ticket() {
        RaiseTicketCommand command =
                new RaiseTicketCommand(1L, "This is a valid ticket");

        assertThatThrownBy(() -> customerCommandService.raiseTicket(command))
                .isInstanceOf(AccessDeniedException.class);
    }

//    @Test
//    @WithMockUser(roles = "SUPPORT")
//    void support_user_can_raise_ticket() {
//        Customer customer = /* create test customer */;
//
//        given(customerRepository.findById(1L))
//                .willReturn(Optional.of(customer));
//
//        RaiseTicketCommand command =
//                new RaiseTicketCommand(1L, "This is a valid ticket");
//
//        customerCommandService.raiseTicket(command);
//
//        // Assert domain change or repository interaction
//    }
}