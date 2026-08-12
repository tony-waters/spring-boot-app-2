package uk.bit1.spring_jpa.messaging.kafka;

import org.apache.kafka.clients.admin.NewTopic;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
class KafkaTopicConfig {

    @Bean
    NewTopic ticketResolvedTopic(
            @Value("${app.kafka.topics.ticket-resolved}") String topicName,
            @Value("${app.kafka.topics.ticket-resolved-partitions:1}") int partitions,
            @Value("${app.kafka.topics.ticket-resolved-replicas:1}") short replicas
    ) {
        return new NewTopic(topicName, partitions, replicas);
    }
}
