echo "Stopping spring-boot-app-2 system ..."
docker compose down -v
docker system prune -f
docker ps -a
echo "spring-boot-app-2 system stopped"
