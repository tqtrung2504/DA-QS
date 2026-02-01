# Stage 1: Build bằng Maven
FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /app

# Copy file cấu hình Maven trước để cache dependency
COPY pom.xml .
RUN mvn -B -q -DskipTests dependency:go-offline

# Copy source và build
COPY src ./src
RUN mvn -B -DskipTests clean package

# Stage 2: Chạy ứng dụng
FROM eclipse-temurin:17-jdk-jammy
WORKDIR /app

# Copy file jar đã build
COPY --from=build /app/target/onlineexam-0.0.1-SNAPSHOT.jar app.jar

# Port mặc định Spring Boot
EXPOSE 8080

# Cho phép truyền thêm JAVA_OPTS khi chạy container
ENV JAVA_OPTS=""

ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS -jar app.jar"]