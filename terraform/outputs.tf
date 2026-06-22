output "alb_dns_name" {
  description = "Public DNS name of the Application Load Balancer"
  value       = module.alb.alb_dns_name
}

output "ecr_repository_url" {
  description = "ECR repository URL for pushing Docker images"
  value       = module.ecr.repository_url
}

output "ecs_cluster_name" {
  description = "ECS cluster name"
  value       = module.ecs.cluster_name
}

output "ecs_service_name" {
  description = "ECS service name"
  value       = module.ecs.service_name
}

output "rds_endpoint" {
  description = "RDS PostgreSQL endpoint"
  value       = module.rds.db_endpoint
  sensitive   = true
}

output "application_url" {
  description = "Application URL (via ALB)"
  value       = "http://${module.alb.alb_dns_name}"
}

output "health_url" {
  description = "Health check URL"
  value       = "http://${module.alb.alb_dns_name}/health"
}

output "swagger_url" {
  description = "Swagger UI URL"
  value       = "http://${module.alb.alb_dns_name}/api-docs"
}
