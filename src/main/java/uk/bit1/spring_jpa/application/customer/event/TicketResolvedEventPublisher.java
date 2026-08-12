package uk.bit1.spring_jpa.application.customer.event;

public interface TicketResolvedEventPublisher {

    void publish(TicketResolvedEvent event);
}
