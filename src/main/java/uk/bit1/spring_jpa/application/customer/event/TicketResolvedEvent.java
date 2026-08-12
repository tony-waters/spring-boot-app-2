package uk.bit1.spring_jpa.application.customer.event;

import java.time.Instant;

public record TicketResolvedEvent(
        Long customerId,
        Long ticketId,
        Instant resolvedAt
) {}
