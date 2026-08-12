package uk.bit1.spring_jpa.messaging.kafka;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;
import uk.bit1.spring_jpa.application.customer.event.TicketResolvedEvent;
import uk.bit1.spring_jpa.application.customer.event.TicketResolvedEventPublisher;

@Component
class TicketResolvedKafkaProducer implements TicketResolvedEventPublisher {

    private final KafkaTemplate<Object, Object> kafkaTemplate;

    @SuppressWarnings("unchecked")
    TicketResolvedKafkaProducer(KafkaTemplate<?, ?> kafkaTemplate) {
        this.kafkaTemplate = (KafkaTemplate<Object, Object>) kafkaTemplate;
    }

    @Value("${app.kafka.topics.ticket-resolved}")
    private String topic;

    @Override
    public void publish(TicketResolvedEvent event) {
        kafkaTemplate.send(topic, event.ticketId().toString(), event);
    }
}
